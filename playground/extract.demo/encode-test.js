// 编码测试：同一段中文，分别用「声明 charset」和「不声明 charset」两种方式发
const http = require('http');

const text = '你好，这是我改的';

http.createServer((req, res) => {
  const url = req.url;
  if (url === '/with-charset') {
    // 方式 A：明确告诉浏览器「我是 UTF-8」
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(text);
  } else if (url === '/no-charset') {
    // 方式 B：不声明编码 —— 浏览器只能自己猜（中文 Windows 上猜成 GBK → 乱码）
    res.end(text);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('试试这两个地址： /with-charset  和  /no-charset');
  }
}).listen(4100, () => {
  console.log('http://localhost:4100/with-charset');
  console.log('http://localhost:4100/no-charset');
});
