import { render } from 'preact';

function PopupApp() {
  return <div>Vinxa Live</div>;
}

const root = document.getElementById('root');
if (root) {
  render(<PopupApp />, root);
}
