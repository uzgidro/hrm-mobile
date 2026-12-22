import { ff } from '../typography';

describe('ff', () => {
  it('names no family: the phone draws its own', () => {
    expect(ff('700')).not.toHaveProperty('fontFamily');
    expect(ff('400', 'text')).toEqual({ fontWeight: '400' });
  });
  it('display weights of the old rounded face come down, titles stay bold', () => {
    expect(ff('900')).toEqual({ fontWeight: '700' });
    expect(ff('700')).toEqual({ fontWeight: '500' });
    expect(ff('700', 'text')).toEqual({ fontWeight: '600' });
  });
});
