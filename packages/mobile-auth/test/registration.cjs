// Local-only opt-in integration helper. The test Laravel process must use the
// loopback SMTP port below. No outbound mail, inbox HTTP endpoint or OTP log.
const net = require('node:net');
const http = require('node:http');
const samples = {
  id_front:
    'iVBORw0KGgoAAAANSUhEUgAAADIAAAAeCAIAAADhM9qrAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAP0lEQVRYhe3OMQHAIADAMEDDHGAX0TOwpxc7EgWZzz7jf9btwDetQqvQKrQKrUKr0Cq0Cq1Cq9AqtAqtQqt4AZ4HAP+bHVMAAAAAAElFTkSuQmCC',
  id_back:
    'iVBORw0KGgoAAAANSUhEUgAAADIAAAAeCAIAAADhM9qrAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAP0lEQVRYhe3OMQHAIADAMEDDZCMRMTOwpxc7EgWZz9njf9btwDetQqvQKrQKrUKr0Cq0Cq1Cq9AqtAqtQqt4AWb6Abh8Az5CAAAAAElFTkSuQmCC',
};
async function registration(url, email, pressSend) {
  if (url !== 'http://127.0.0.1:8018/api/v1' || !/^[-a-z0-9]+-\d{13}@example\.com$/.test(email)) {
    throw new Error('Use the isolated local Laravel SMTP test setup on port 8018.');
  }
  let code;
  const server = net.createServer((socket) => {
    socket.setTimeout(15000, () => socket.destroy());
    socket.on('error', () => socket.destroy());
    const reply = (msg) => socket.write(msg + '\r\n');
    let buffer = '',
      message = '',
      data = false,
      accepted = false;
    reply('220 localhost');
    socket.on('data', (chunk) => {
      buffer += chunk.toString();
      if (buffer.length + message.length > 65536) {
        socket.destroy();
        return;
      }
      let end;
      while ((end = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line !== '.') {
            message += line + '\r\n';
            continue;
          }
          data = false;
          code = message.replace(/=\r\n/g, '').match(/>([0-9]{6})<\/p>/)?.[1];
          reply(code ? '250 OK' : '550 Invalid test message');
        } else if (/^RCPT TO:/i.test(line)) {
          accepted = line.includes('<' + email + '>');
          reply(accepted ? '250 OK' : '550 Test recipient only');
        } else if (line === 'DATA' && accepted) {
          data = true;
          reply('354 Send message');
        } else if (line === 'QUIT') {
          socket.end('221 Bye\r\n');
        } else if (/^(EHLO |HELO |MAIL FROM:|RSET|NOOP)/i.test(line)) reply('250 localhost');
        else reply('550 Not supported');
      }
    });
  });
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(10258, '127.0.0.1', resolve),
  );
  try {
    if (pressSend) await pressSend();
    else
      await new Promise((resolve, reject) => {
        const req = http.request(
          url + '/auth/registration-code',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          },
          (res) => {
            res.resume();
            if (res.statusCode === 204) resolve();
            else reject(new Error('Test email request returned ' + res.statusCode));
          },
        );
        req.on('error', reject);
        req.setTimeout(12000, () => req.destroy());
        req.end(JSON.stringify({ email }));
      });
    if (!code) throw new Error('No registration email received on test SMTP.');
    return { ...samples, otp: code };
  } finally {
    server.close();
  }
}
module.exports = { registration, samples };
