/**
 * Phone website: Alert.alert, which react-native-web leaves empty, drawn like
 * the iPhone's own alert. Plain DOM on top of everything, so it also covers an
 * open Modal, as in the app. Alerts wait for each other.
 */
const SPRING = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
const FONT = '-apple-system, BlinkMacSystemFont, "Rubik", system-ui, sans-serif';

const queue = [];
let current = null;

const el = (tag, style, text) => {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  if (text != null) node.textContent = text;
  return node;
};

function buildButton(button, alone) {
  const node = el(
    'button',
    {
      flex: alone ? '0 0 auto' : '1 1 0',
      minWidth: '0',
      minHeight: '48px',
      padding: '10px 14px',
      border: '0',
      borderRadius: '24px',
      background: 'rgba(120,120,128,0.16)',
      color: button.style === 'destructive' ? '#ff383c' : '#000',
      font: `${button.isPreferred ? 600 : 500} 17px/22px ${FONT}`,
      cursor: 'pointer',
      touchAction: 'manipulation',
      transition: 'background 0.12s',
    },
    button.text || 'אישור',
  );
  node.type = 'button';
  const press = on => () => {
    node.style.background = `rgba(120,120,128,${on ? 0.34 : 0.16})`;
  };
  node.addEventListener('pointerdown', press(true));
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(name =>
    node.addEventListener(name, press(false)),
  );
  node.addEventListener('click', () => close(button));
  return node;
}

function showNext() {
  if (current || !queue.length) return;
  current = queue.shift();
  const {title, message, buttons} = current;
  document.activeElement?.blur?.();

  const root = el('div', {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483000',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    background: 'rgba(0,0,0,0.3)',
    opacity: '0',
    transition: 'opacity 0.2s',
    direction: 'rtl',
    touchAction: 'none',
  });
  root.setAttribute('role', 'alertdialog');
  root.setAttribute('aria-modal', 'true');
  // The screen below must not feel touches meant for the alert.
  ['touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click'].forEach(
    name => root.addEventListener(name, event => event.stopPropagation()),
  );

  const card = el('div', {
    boxSizing: 'border-box',
    width: '300px',
    maxWidth: '100%',
    maxHeight: '100%',
    overflowY: 'auto',
    padding: '22px 14px 14px',
    borderRadius: '34px',
    background: 'rgba(250,250,252,0.94)',
    backdropFilter: 'blur(24px) saturate(1.6)',
    webkitBackdropFilter: 'blur(24px) saturate(1.6)',
    boxShadow: '0 12px 48px rgba(0,0,0,0.28)',
    color: '#000',
    textAlign: 'right',
    transform: 'scale(1.12)',
    transition: `transform 0.28s ${SPRING}`,
  });
  const line = {padding: '0 8px', whiteSpace: 'pre-line', overflowWrap: 'anywhere'};
  if (title) {
    card.append(el('div', {...line, font: `600 17px/22px ${FONT}`}, title));
    root.setAttribute('aria-label', title);
  }
  if (message) {
    card.append(
      el(
        'div',
        {
          ...line,
          marginTop: title ? '8px' : '0',
          color: title ? 'rgba(60,60,67,0.85)' : '#000',
          font: `400 ${title ? '15px/20px' : '17px/22px'} ${FONT}`,
        },
        message,
      ),
    );
  }

  // Two buttons sit side by side with cancel first; more are stacked, cancel last.
  const stacked =
    buttons.length !== 2 || buttons.some(b => (b.text || '').length > 13);
  const cancels = buttons.filter(b => b.style === 'cancel');
  const others = buttons.filter(b => b.style !== 'cancel');
  const row = el('div', {
    display: 'flex',
    flexDirection: stacked ? 'column' : 'row',
    gap: '8px',
    marginTop: '20px',
  });
  (stacked ? [...others, ...cancels] : [...cancels, ...others]).forEach(button =>
    row.append(buildButton(button, stacked)),
  );
  card.append(row);
  root.append(card);
  document.body.append(root);
  current.root = root;
  root.getBoundingClientRect();
  root.style.opacity = '1';
  card.style.transform = 'none';
}

function close(button) {
  const closing = current;
  if (!closing || closing.closed) return;
  closing.closed = true;
  closing.root.style.opacity = '0';
  closing.root.style.pointerEvents = 'none';
  setTimeout(() => {
    closing.root.remove();
    current = null;
    showNext();
  }, 200);
  // Inside the tap itself: opening a tab, a file or the camera needs that.
  button?.onPress?.();
}

/** Browser back and Escape: the cancel button, or the only one there is. */
function dismissAlert() {
  if (!current) return false;
  const {buttons} = current;
  const button =
    buttons.find(b => b.style === 'cancel') ||
    (buttons.length === 1 ? buttons[0] : null);
  if (button) close(button);
  return true;
}

document.addEventListener(
  'keyup',
  event => {
    if (event.key === 'Escape' && dismissAlert()) event.stopImmediatePropagation();
  },
  true,
);

class Alert {
  static alert(title, message, buttons) {
    queue.push({
      title: title ? String(title) : '',
      message: message ? String(message) : '',
      buttons: buttons?.length ? buttons : [{text: 'אישור'}],
    });
    showNext();
  }
}

export default Alert;
