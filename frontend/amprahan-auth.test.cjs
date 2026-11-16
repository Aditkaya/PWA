const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the submit/login handlers with a rejected session and fresh credentials.
const values = [];
let cursor = 0;
let tree;
let token = 'expired-token';
let requestInterceptor;
let loginFails = true;
const requests = [];
const navigations = [];
const alerts = [];
const event = { preventDefault() {} };
const authError = { isAxiosError: true, response: { status: 401, data: { message: 'Silakan masuk kembali' } } };
const api = {
  interceptors: { request: { use(fn) { requestInterceptor = fn; } } },
  async post(url, body) {
    const config = requestInterceptor({ headers: {} });
    requests.push({ url, body, ...config });
    if (config.headers.Authorization !== 'Bearer fresh-token') throw authError;
    return { data: { message: 'Permintaan amprahan berhasil diajukan' } };
  },
};
const mocks = {
  react: { useState(initial) {
    const index = cursor++;
    if (!(index in values)) values[index] = initial;
    return [values[index], value => { values[index] = value; }];
  } },
  'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
  'react-router-dom': {
    useNavigate: () => destination => navigations.push(destination),
    useLocation: () => ({ state: { jenisAmprahan: 'lainnya', tujuanPermintaan: 'Kantor' } }),
  },
  'lucide-react': {},
  axios: { create: () => api, isAxiosError: error => !!error?.isAxiosError },
  '../../store/auth.store': { useAuthStore: () => ({
    user: { id: 1, username: 'ani' },
    async login(username, password) {
      assert.equal(username, 'ani');
      if (loginFails) throw authError;
      assert.equal(password, 'correct-password');
      token = 'fresh-token';
    },
  }) },
  '../../services/axios': { default: api, __esModule: true },
  './AmprahanRequest.css': {},
};
function load(file) {
  const source = fs.readFileSync(path.join(__dirname, file), 'utf8')
    .replace('import.meta.env.VITE_API_BASE_URL', 'undefined');
  const output = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(output, {
    exports, require: name => {
      assert.ok(name in mocks, `Unexpected import: ${name}`);
      return mocks[name];
    },
    localStorage: { getItem: () => token }, alert: message => alerts.push(message),
  }, { filename: file });
  return exports;
}
load('src/services/axios.ts');
const Component = load('src/pages/Amprahan/AmprahanRequest.tsx').default;
function render() { cursor = 0; tree = Component(); }
function nodes(node = tree) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(child => child == null ? [] : nodes(child))];
}
const find = predicate => {
  const node = nodes().find(predicate);
  assert.ok(node, 'Expected form element');
  return node.props;
};
const byId = id => find(node => node.props?.id === id);
const mainForm = () => find(node => node.type === 'form' && node.props.className === 'request-form');
const loginForm = () => find(node => node.type === 'form' && node.props.className === 'amprahan-login-panel');
const change = (id, value) => { byId(id).onChange({ target: { value } }); render(); };

(async () => {
  render();
  for (const [prefix, value] of [['nama-barang-', 'Isolasi kabel'], ['jumlah-', '1'], ['satuan-', 'Pcs']]) {
    const input = find(node => node.type === 'input' && node.props.id.startsWith(prefix));
    change(input.id, value);
  }
  await mainForm().onSubmit(event);
  render();
  loginForm();
  assert.equal(requests[0].headers.Authorization, 'Bearer expired-token');
  assert.equal(navigations.length, 0);
  change('amprahan-password', 'wrong-password');
  await loginForm().onSubmit(event);
  render();
  assert.ok(nodes().some(node => node.props?.role === 'alert' && node.props.children === 'Silakan masuk kembali'));
  loginFails = false;
  change('amprahan-password', 'correct-password');
  await loginForm().onSubmit(event);
  render();
  assert.ok(!nodes().some(node => node.props?.className === 'amprahan-login-panel'));
  assert.equal(requests.length, 1, 'Login must not send a duplicate request');
  await mainForm().onSubmit(event);
  assert.equal(requests[1].headers.Authorization, 'Bearer fresh-token');
  assert.deepEqual(requests[1].body, requests[0].body, 'All draft fields must survive reauthentication');
  assert.equal(requests[1].body.items[0].nama_barang, 'Isolasi kabel');
  assert.equal(navigations[0], '/amprahan/tanda-terima');
  assert.equal(alerts.length, 1);
  console.log('Amprahan expired session, failed login, draft preservation, fresh token and retry OK');
})().catch(error => { console.error(error); process.exitCode = 1; });
