import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '../client';
import { withoutUnknownFields } from '../olderServer';

const refused = (...fields: string[]) => ({ detail: fields.map((f) => ({ type: 'extra_forbidden', loc: ['body', f] })) });
const trim = (body: object, answer: unknown, url = 'sanatorium/arrivals') => {
  const r = withoutUnknownFields(url, JSON.stringify(body), answer);
  return r === null ? null : JSON.parse(r);
};

describe('a server older than the app', () => {
  it('drops only the refused optional fields', () => {
    expect(trim({ room_id: 1, with_treatment: true, guest_type: 'leisure' }, refused('with_treatment'))).toEqual({ room_id: 1, guest_type: 'leisure' });
    expect(trim({ members: [{ a: 1, guest_type: 'x' }] }, { detail: [{ type: 'extra_forbidden', loc: ['body', 'members', 0, 'guest_type'] }] })).toEqual({ members: [{ a: 1 }] });
  });
  it('a typed price is kept, so the answer reaches the person', () => {
    expect(trim({ price_per_day_treatment: null }, refused('price_per_day_treatment'))).toEqual({});
    expect(trim({ price_per_day_treatment: '260000.00' }, refused('price_per_day_treatment'))).toBeNull();
  });
  it('leaves other answers, unknown fields and other modules alone', () => {
    expect(trim({ room_id: 'x' }, { detail: [{ type: 'int_parsing', loc: ['body', 'room_id'] }] })).toBeNull();
    expect(trim({ full_nam: 'x' }, refused('full_nam'))).toBeNull();
    expect(trim({ with_treatment: true }, refused('with_treatment'), 'orders')).toBeNull();
    expect(trim({ with_treatment: true }, { code: 'room_full' })).toBeNull();
    expect(withoutUnknownFields('sanatorium/arrivals', new FormData(), refused('with_treatment'))).toBeNull();
  });
  it('the client sends the request once more, and only once', async () => {
    const mock = new MockAdapter(apiClient);
    // Read at the call: the client edits the same config object for the second try.
    const sent: unknown[] = [];
    mock.onPost('sanatorium/arrivals').reply((c) => {
      sent.push(JSON.parse(c.data));
      return [422, refused(sent.length === 1 ? 'with_treatment' : 'guest_type')];
    });
    await expect(apiClient.post('sanatorium/arrivals', { with_treatment: true, guest_type: 'x' })).rejects.toMatchObject({ response: { status: 422 } });
    expect(sent).toEqual([{ with_treatment: true, guest_type: 'x' }, { guest_type: 'x' }]);
    mock.restore();
  });
});
