// Kiểm tra phần khóa nội dung thông báo bằng đúng ví dụ trong RFC 8291, mục 5:  node tests/bao.mjs
import { seal, newKeys } from '../web/push.js';
const un = text => Uint8Array.from(Buffer.from(text, 'base64url')), curve = { name: 'ECDH', namedCurve: 'P-256' };
const open = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', point = un(open), part = (from, to) => Buffer.from(point.slice(from, to)).toString('base64url');
const pair = {
  publicKey: await crypto.subtle.importKey('raw', point, curve, true, []),
  privateKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: part(1, 33), y: part(33, 65), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, curve, false, ['deriveBits']),
};
const made = await seal('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, { pair, salt: un('DGv6ra1nlYgDCS1FRnbzlw') });
const want = 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';
const got = Buffer.from(made).toString('base64url'), keys = await newKeys();
console.log(got === want ? 'PASS khóa nội dung đúng từng byte với ví dụ của RFC 8291' : `FAIL khóa nội dung lệch với RFC 8291\n${got}\n${want}`);
console.log(un(keys.open).length === 65 && keys.secret.d ? 'PASS tạo được cặp khóa của trang' : 'FAIL cặp khóa của trang');
