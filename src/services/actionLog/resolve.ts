// What was pressed, read from React's own tree: from the touched instance upwards, the way Sentry's
// touch boundary does it. It relies on PROPS (accessibilityLabel, role, onPress, title, testID) and
// the texts inside, not on component names, which are minified in a release build.

export type Fiber = {
  return: Fiber | null;
  child: Fiber | null;
  sibling: Fiber | null;
  memoizedProps: unknown;
  elementType?: unknown;
  type?: unknown;
};

export type PressKind = 'button' | 'link' | 'tab' | 'menu' | 'checkbox' | 'row' | 'image' | 'other';

export type Pressed = {
  /** A private zone (the PIN pad): only its name, never what was touched inside. */
  private?: string;
  kind: PressKind;
  target?: string;
  place?: string;
  /** The state the press leads to, as the browser reports it: a radio stays on, the rest flip. */
  checked?: boolean;
  /** One of several options (a chip, a radio, a switch): naming it tells what was chosen. */
  choice?: boolean;
};

type Props = Record<string, unknown>;

const MAX_UP = 80;
const MAX_NODES = 150;
const MAX_TEXTS = 3;
/** Values shown once that must never be copied into the journal. */
const SECRET_TEST_ID = /^(issued-password|cred-(login|password)|card-(login|password)|result-(login|password)-|zoom-passcode)/;
const ROLES: Record<string, PressKind> = {
  button: 'button', link: 'link', tab: 'tab', menuitem: 'menu', menu: 'menu',
  checkbox: 'checkbox', switch: 'checkbox', radio: 'checkbox', togglebutton: 'checkbox',
  image: 'image', imagebutton: 'button',
};
const GENERIC_NAMES = new Set(['View', 'Text', 'Pressable', 'Animated', 'ScrollView', 'Component', 'Fragment']);

const propsOf = (f: Fiber): Props => (f.memoizedProps && typeof f.memoizedProps === 'object' ? (f.memoizedProps as Props) : {});
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const label = (p: Props) => str(p.accessibilityLabel) ?? str(p['aria-label']);
const roleOf = (p: Props) => str(p.accessibilityRole) ?? str(p.role);
/** A text field. (expo-image also has a `placeholder`, but never a string one.) */
const isField = (p: Props) =>
  typeof p.onChangeText === 'function' || typeof p.secureTextEntry === 'boolean' ||
  (typeof p.placeholder === 'string' && typeof p.onPress !== 'function');
const isPressable = (p: Props) =>
  typeof p.onPress === 'function' || typeof p.onLongPress === 'function' || typeof p.onValueChange === 'function' ||
  typeof p.onClick === 'function' || (roleOf(p) ?? '') in ROLES;

/** The first few texts drawn inside a subtree (typed values are never read). */
function textsIn(root: Fiber): string[] {
  const out: string[] = [];
  const stack: Fiber[] = [root];
  let seen = 0;
  while (stack.length && out.length < MAX_TEXTS && seen < MAX_NODES) {
    const f = stack.pop()!;
    seen += 1;
    if (f !== root && f.sibling) stack.push(f.sibling);
    const raw: unknown = f.memoizedProps;
    let text: string | undefined;
    if (typeof raw === 'string' || typeof raw === 'number') text = String(raw);
    else {
      const p = propsOf(f);
      if (isField(p) || f.type === 'input' || f.type === 'textarea' || p.actionPrivate || SECRET_TEST_ID.test(str(p.testID) ?? '')) continue;
      // On the web a lone string child is set on the element itself, without a fiber of its own.
      const children = p.children;
      if (typeof f.type === 'string' && (typeof children === 'string' || typeof children === 'number')) text = String(children);
    }
    if (text?.trim()) {
      if (!out.includes(text.trim())) out.push(text.trim());
    } else if (f.child) stack.push(f.child);
  }
  return out;
}

/** The `name` of the first icon in a subtree: an icon button without a label is still «close». */
function iconIn(root: Fiber): string | undefined {
  const stack: Fiber[] = [root];
  let seen = 0;
  while (stack.length && seen < 40) {
    const f = stack.pop()!;
    seen += 1;
    if (f !== root && f.sibling) stack.push(f.sibling);
    const p = propsOf(f);
    if (str(p.name) && 'size' in p) return str(p.name);
    if (f.child) stack.push(f.child);
  }
  return undefined;
}

function componentName(f: Fiber): string | undefined {
  const type = f.elementType as { displayName?: string; name?: string } | string | null | undefined;
  if (!type || typeof type === 'string') return undefined;
  const name = type.displayName ?? type.name;
  return name && name.length > 3 && /^[A-Z][a-z]/.test(name) && !GENERIC_NAMES.has(name) ? name : undefined;
}

export function resolvePress(start: Fiber | null | undefined, windowWord = 'Oyna'): Pressed {
  const chain: Fiber[] = [];
  for (let f = start ?? null; f && chain.length < MAX_UP; f = f.return) chain.push(f);

  for (const f of chain) {
    const secret = str(propsOf(f).actionPrivate);
    if (secret) return { private: secret, kind: 'other' };
  }

  const at = chain.findIndex((f) => isPressable(propsOf(f)) || isField(propsOf(f)));
  const hit = at >= 0 ? chain[at]! : null;
  const result: Pressed = { kind: 'other' };

  if (hit && isField(propsOf(hit))) {
    // A text field: its name, never its content.
    result.target = fieldLabel(chain[0]!);
  } else if (hit) {
    // The same press target is several fibers (the component and the views it draws).
    const own = chain.slice(at, at + 6);
    const role = own.map((f) => roleOf(propsOf(f))).find((r) => r && r in ROLES);
    const state = own.map((f) => propsOf(f).accessibilityState as { checked?: unknown } | undefined).find((s) => s && s.checked !== undefined);
    const checked = state?.checked ?? own.map((f) => propsOf(f).checked).find((v) => typeof v === 'boolean');
    const texts = textsIn(hit);
    result.kind = role ? ROLES[role]! : 'button';
    if (typeof checked === 'boolean') result.checked = role === 'radio' || !checked;
    result.choice =
      result.kind === 'checkbox' || typeof checked === 'boolean' ||
      (result.kind !== 'tab' &&
        own.some((f) => (propsOf(f).accessibilityState as { selected?: unknown } | undefined)?.selected !== undefined || typeof propsOf(f).selected === 'boolean'));
    const testId = own.map((f) => str(propsOf(f).testID)).find(Boolean);
    if (testId && /(^|-)row(-|$)/.test(testId)) result.kind = 'row';
    result.target =
      own.map((f) => label(propsOf(f))).find(Boolean) ??
      (texts.length ? texts.join(' · ').slice(0, 120) : undefined) ??
      own.map((f) => str(propsOf(f).title) ?? str(propsOf(f).label)).find(Boolean) ??
      testId ??
      iconIn(hit) ??
      chain.slice(at, at + 10).map(componentName).find(Boolean);
  } else {
    // Nothing interactive: name it only when the finger was on a text itself.
    const head = chain.slice(0, 2);
    const own = head.map((f) => label(propsOf(f))).find(Boolean);
    const first = chain[0];
    const isText = !!first && (typeof first.memoizedProps === 'string' || typeof propsOf(first).children === 'string');
    const secretText = chain.slice(0, 4).some((f) => SECRET_TEST_ID.test(str(propsOf(f).testID) ?? ''));
    result.target = own ?? (isText && !secretText ? textsIn(first)[0]?.slice(0, 80) : undefined);
  }

  // Where: the open window's title, else the nearest titled section or row around the target.
  let section: string | undefined;
  let windowTitle: string | undefined;
  let inWindow = false;
  for (const f of chain.slice(at >= 0 ? at + 1 : 0)) {
    const p = propsOf(f);
    const title = str(p.title);
    const isWindow = typeof p.onRequestClose === 'function' || (typeof p.visible === 'boolean' && (typeof p.onClose === 'function' || typeof p.onCancel === 'function'));
    if (isWindow) inWindow = true;
    if (title && title !== result.target) {
      if (isWindow) windowTitle = title;
      else section ??= title;
    }
    if (windowTitle) break;
  }
  if (inWindow || windowTitle) {
    const win = windowTitle ? `${windowWord}: ${windowTitle}` : windowWord;
    result.place = section && section !== windowTitle ? `${win} / ${section}` : win;
  } else result.place = section;
  return result;
}

/** The name of a text field: its label, the labelled wrapper around it, or its placeholder. */
export function fieldLabel(start: Fiber | null | undefined): string | undefined {
  const chain: Fiber[] = [];
  for (let f = start ?? null; f && chain.length < 12; f = f.return) chain.push(f);
  return (
    chain.map((f) => label(propsOf(f))).find(Boolean) ??
    chain.map((f) => str(propsOf(f).label)).find(Boolean) ??
    chain.map((f) => str(propsOf(f).placeholder)).find(Boolean) ??
    chain.map((f) => str(propsOf(f).testID)).find(Boolean)
  );
}

/** The fiber behind a React event's target: a DOM node on the web, the instance on a phone. */
export function fiberOfEvent(e: unknown): Fiber | null {
  const event = e as { _targetInst?: Fiber | null; target?: unknown } | null | undefined;
  return event?._targetInst ?? fiberOfNode(event?.target);
}

export function fiberOfNode(node: unknown): Fiber | null {
  let el = node as (Record<string, unknown> & { parentNode?: unknown }) | null | undefined;
  for (let i = 0; el && typeof el === 'object' && i < 20; i += 1) {
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    if (key) return el[key] as Fiber;
    el = el.parentNode as typeof el;
  }
  return null;
}
