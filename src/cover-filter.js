// Обложка профиля из аватара. SVG-фильтр растягивает аватар (A×A px) на ширину W, размывает и рисует сверху его же чётким.
// top — отступ аватара от верха карточки, H — высота обложки. Лишнее по краям обрезает overflow карточки.
// В design.css вызывается как COVER_FILTER(A, W, top, H).
module.exports = (A, W, top, H, blur) => {
  blur = blur || Math.round(H * .36);
  const P = blur * 3, L = 80, X = -L - P, Y = -top - P, fw = 2000 + 2 * P, fh = H + 2 * P + A;
  const a = Math.round(A * .14), b = A - a, x1 = -L / 2, x2 = W - L / 2, y1 = -top, y2 = H - top;
  // смещение до нужной точки аватара в узлах градиента; за краями держим крайнюю точку
  const need = (lo, p1, p2, hi) => [[lo, a - lo], [p1, a - p1], [p2, b - p2], [hi, b - hi]];
  const nx = need(X, x1, x2, X + fw), ny = need(Y, y1, y2, Y + fh);
  const S = 2 * Math.ceil(Math.max(...[...nx, ...ny].map(n => Math.abs(n[1]))) + 2);
  const stops = (n, lo, len, k) => n.map(([p, d]) => `<stop offset='${((p - lo) / len).toFixed(4)}' stop-color='rgb(${[0, 1, 2].map(i => i === k ? ((.5 + d / S) * 100).toFixed(2) + '%' : '0%').join(' ')})'/>`).join('');
  const map = `<svg xmlns='http://www.w3.org/2000/svg' width='${fw}' height='${fh}'><linearGradient id='r'>${stops(nx, X, fw, 0)}</linearGradient><linearGradient id='g' x2='0' y2='1'>${stops(ny, Y, fh, 1)}</linearGradient><path fill='url(#r)' d='M0 0h${fw}v${fh}H0z'/><path fill='url(#g)' style='mix-blend-mode:screen' d='M0 0h${fw}v${fh}H0z'/></svg>`;
  const e = s => s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, '%22');
  // низ плавно растворяется: те же доли, что в маске .profile-head::after
  const fade = `<svg xmlns='http://www.w3.org/2000/svg' width='9' height='${H}'><linearGradient id='g' x2='0' y2='1'>${[[.3, 1], [.5, .74], [.7, .34], [.86, .09], [1, 0]].map(([o, k]) => `<stop offset='${o}' stop-opacity='${k}'/>`).join('')}</linearGradient><path fill='url(#g)' d='M0 0h9v${H}H0z'/></svg>`;
  const strip = `x='${-L}' y='${-top}' width='2000' height='${H}'`;
  const box = `x='${X}' y='${Y}' width='${fw}' height='${fh}'`;
  const f = `<svg xmlns='http://www.w3.org/2000/svg'><filter id='c' filterUnits='userSpaceOnUse' color-interpolation-filters='sRGB' ${box}><feImage result='m' preserveAspectRatio='none' href="data:image/svg+xml,${e(map).replace(/'/g, '%27')}" ${box}/><feGaussianBlur in='SourceGraphic' stdDeviation='${Math.round(A / 20)}'/><feDisplacementMap in2='m' scale='${S}' xChannelSelector='R' yChannelSelector='G'/><feGaussianBlur stdDeviation='${blur}'/><feColorMatrix values='.8 0 0 0 0 0 .8 0 0 0 0 0 .8 0 0 0 0 0 1 0' ${strip} result='d'/><feImage result='f' preserveAspectRatio='none' href="data:image/svg+xml,${e(fade).replace(/'/g, '%27')}" ${strip}/><feComposite in='d' in2='f' operator='in' result='b'/><feMerge><feMergeNode in='b'/><feMergeNode in='SourceGraphic'/></feMerge></filter></svg>`;
  // именно base64: другую запись Шикимори при сохранении портит
  return `url("data:image/svg+xml;base64,${Buffer.from(f).toString('base64')}#c")`;
};
