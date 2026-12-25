// Переводит решение с формулами LaTeX в текст для диктовки. Модель пишет формулы,
// а как их произносить, решает этот файл: так дроби и буквы читаются всегда одинаково.
(function () {
'use strict';

// Буквы тянем, чтобы их было слышно отчётливо: «эррр», а не «эр».
const LATIN = { a: 'ааа', b: 'бэээ', c: 'цэээ', d: 'дэээ', e: 'еее', f: 'эффф', g: 'жэээ', h: 'ашшш', i: 'иии', j: 'жиии', k: 'кааа', l: 'элль', m: 'эммм', n: 'эннн', o: 'ооо', p: 'пэээ', q: 'кууу', r: 'эррр', s: 'эссс', t: 'тэээ', u: 'ууу', v: 'вэээ', w: 'дубль вэээ', x: 'иккс', y: 'игрек', z: 'зэтт' };
const GREEK = { alpha: 'альфа', beta: 'бэта', gamma: 'гамма', delta: 'дельта', epsilon: 'эпсилон', varepsilon: 'эпсилон', zeta: 'дзета', eta: 'эта', theta: 'тэта', vartheta: 'тэта', kappa: 'каппа', lambda: 'лямбда', mu: 'мю', nu: 'ню', xi: 'кси', pi: 'пи', rho: 'ро', sigma: 'сигма', tau: 'тау', phi: 'фи', varphi: 'фи', chi: 'хи', psi: 'пси', omega: 'омега' };
const UNI = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', θ: 'theta', λ: 'lambda', μ: 'mu', µ: 'mu', ν: 'nu', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega', Δ: 'Delta', Φ: 'Phi', Ω: 'Omega' };
const OPS = {
  '=': 'равно', '+': 'плюс', '-': 'минус', '−': 'минус', '*': 'умножить на', '·': 'умножить на', '×': 'умножить на', '/': 'разделить на', '<': 'меньше', '>': 'больше', '≈': 'приблизительно равно', '≤': 'меньше или равно', '≥': 'больше или равно', '±': 'плюс минус',
  cdot: 'умножить на', times: 'умножить на', div: 'разделить на', approx: 'приблизительно равно', sim: 'порядка', equiv: 'тождественно равно', neq: 'не равно', ne: 'не равно', le: 'меньше или равно', leq: 'меньше или равно', ge: 'больше или равно', geq: 'больше или равно', ll: 'много меньше', gg: 'много больше', pm: 'плюс минус', mp: 'минус плюс', propto: 'пропорционально', to: 'стремится к', rightarrow: 'стремится к', Rightarrow: '. Отсюда,', implies: '. Отсюда,', Longrightarrow: '. Отсюда,', in: 'принадлежит', Leftrightarrow: 'равносильно', perp: 'перпендикулярно', parallel: 'параллельно'
};
const FUNCS = { sin: 'синус', cos: 'косинус', tan: 'тангенс', tg: 'тангенс', cot: 'котангенс', ctg: 'котангенс', arcsin: 'арксинус', arccos: 'арккосинус', arctan: 'арктангенс', arctg: 'арктангенс', ln: 'натуральный логарифм', lg: 'десятичный логарифм', log: 'логарифм', exp: 'экспонента', lim: 'предел', res: 'вычет', Res: 'вычет', Re: 'действительная часть', Im: 'мнимая часть', arg: 'аргумент', Arg: 'аргумент', Ln: 'Логарифм большое', sh: 'гиперболический синус', sinh: 'гиперболический синус', ch: 'гиперболический косинус', cosh: 'гиперболический косинус', th: 'гиперболический тангенс', tanh: 'гиперболический тангенс', max: 'максимум', min: 'минимум' };
const SKIP = new Set(['left', 'right', 'big', 'Big', 'bigl', 'bigr', 'displaystyle', 'limits', 'quad', 'qquad', ',', ';', ':', '!', ' ', 'boxed', 'textstyle']);

// модель иногда пишет ln или sin без косой черты, и тогда это читалось по буквам
const BARE = /(?<![\\a-zA-Z]|\\(?:text|mathrm|operatorname)\{)(arcsin|arccos|arctan|arctg|sin|cos|ctg|tg|ln|lg|log|exp)/g;
function tokenize(s) {
  s = s.replace(BARE, '\\$1 ').replace(/(?<![a-zA-Z\\]|\\(?:text|mathrm|operatorname)\{)(Res|res|Re|Im|Arg|Ln)(?![a-z])/g, '\\$1 ');
  const re = /\\[a-zA-Z]+|\\.|\d+(?:[.,]\d+)?|\s+|./gu;
  return (s.match(re) || []).filter(t => !/^\s+$/.test(t));
}

// Разбор в список узлов: {k:'letter'|'num'|'op'|'group'|'frac'|..., sub, sup}
function parse(tokens) {
  let i = 0;
  const raw = () => { // содержимое {…} как обычный текст, для \text{…}
    let out = '', depth = 0;
    if (tokens[i] !== '{') return tokens[i++] || '';
    i++;
    while (i < tokens.length) { const t = tokens[i++]; if (t === '{') depth++; else if (t === '}') { if (!depth--) break; } else out += (out && /^[\d\\]/.test(t) ? ' ' : '') + t; }
    return out;
  };
  function arg() {
    if (tokens[i] === '{') { i++; const g = seq('}'); return { k: 'group', body: g }; }
    let t = tokens[i];
    if (t && /^\d\d/.test(t)) { tokens[i] = t.slice(1); return { k: 'num', v: t[0] }; } // x^23 это x в квадрате и тройка
    return one() || { k: 'group', body: [] };
  }
  function one() {
    const t = tokens[i++];
    if (t === undefined) return null;
    if (t === '{') return { k: 'group', body: seq('}') };
    if (/^\d/.test(t)) return { k: 'num', v: t.replace('.', ',') };
    if (t[0] === '\\') {
      const c = t.slice(1);
      if (SKIP.has(c)) return { k: 'none' };
      if (c === 'frac' || c === 'dfrac' || c === 'tfrac') return { k: 'frac', num: arg(), den: arg() };
      if (c === 'sqrt') { let n = null; if (tokens[i] === '[') { i++; n = seq(']'); } return { k: 'sqrt', n, body: arg() }; }
      if (c === 'vec' || c === 'overrightarrow' || c === 'mathbf') return { k: 'vec', body: arg() };
      if (c === 'bar' || c === 'overline') return { k: 'word', v: 'с чертой', body: arg() };
      if (c === 'mathbb') { const a = raw(); return { k: 'text', v: a === 'C' ? 'множество комплексных чисел' : a === 'R' ? 'множество вещественных чисел' : a }; }
      if (c === 'dot') return { k: 'word', v: 'производная по времени', body: arg() };
      if (c === 'hat' || c === 'tilde') return arg();
      if (c === 'mathcal' || c === 'mathscr') { const a = raw(); return /E/.test(a) ? { k: 'text', v: 'эдэс' } : { k: 'text', v: LATIN[a.toLowerCase()] || a }; }
      if (c === 'text' || c === 'mathrm' || c === 'textrm' || c === 'operatorname') { const a = raw().replace(/\\[,; ]/g, ' ').trim(); if (FUNCS[a]) return { k: 'func', v: a }; return { k: 'text', v: /^[a-zA-Z]{1,3}$/.test(a) ? [...a].map(x => LATIN[x.toLowerCase()]).join(' ') : a }; }
      if (GREEK[c]) return { k: 'letter', v: c, greek: true };
      if (GREEK[c.toLowerCase()]) return { k: 'letter', v: c, greek: true };
      if (OPS[c]) return { k: 'op', v: OPS[c] };
      if (FUNCS[c]) return { k: 'func', v: c };
      if (c === 'int' || c === 'oint') return { k: 'big', v: c === 'oint' ? 'интеграл по замкнутому контуру' : 'интеграл' };
      if (c === 'sum') return { k: 'big', v: 'сумма' };
      if (c === 'partial') return { k: 'text', v: 'дэ частное', glue: true };
      if (c === 'nabla') return { k: 'text', v: 'набла' };
      if (c === 'infty') return { k: 'text', v: 'бесконечность' };
      if (c === 'circ') return { k: 'text', v: 'градусов' };
      if (c === 'prime') return { k: 'text', v: 'штрих' };
      if (c === 'ell') return { k: 'letter', v: 'l' };
      if (c === 'varnothing' || c === 'ldots' || c === 'dots' || c === 'cdots') return { k: 'text', v: 'и так далее' };
      if (c === '{' || c === '}') return { k: c === '{' ? 'open' : 'close' };
      if (c === '|') return { k: 'bar' };
      if (c === '%') return { k: 'text', v: 'процентов' };
      return { k: 'none' };
    }
    if (UNI[t]) return { k: 'letter', v: UNI[t], greek: true };
    if (/^[a-zA-Z]$/.test(t)) return { k: 'letter', v: t };
    if (t === '(' || t === '[') return { k: 'open' };
    if (t === ')' || t === ']') return { k: 'close' };
    if (t === '|') return { k: 'bar' };
    if (t === "'") return { k: 'text', v: 'штрих', post: true };
    if (OPS[t]) return { k: 'op', v: OPS[t] };
    if (t === ',') return { k: 'punct', v: ',' };
    if (t === '.' || t === ';') return { k: 'punct', v: '.' };
    if (t === '%') return { k: 'text', v: 'процентов' };
    if (t === '!') return { k: 'text', v: 'факториал', post: true };
    if (t === '}' || t === '&' || t === '~' || t === '$') return { k: 'none' };
    return { k: 'text', v: t };
  }
  function seq(end) {
    const out = [];
    while (i < tokens.length) {
      const t = tokens[i];
      if (t === end) { i++; break; }
      if (t === '^' || t === '_') {
        i++;
        const a = arg(); let base = out[out.length - 1];
        if (!base) { base = { k: 'none' }; out.push(base); }
        base[t === '^' ? 'sup' : 'sub'] = a;
        continue;
      }
      const n = one();
      if (n && n.k !== 'none') out.push(n);
    }
    return out;
  }
  return seq(null);
}

const flat = n => !n ? [] : n.k === 'group' && !n.sub && !n.sup ? n.body : [n];
const simple = n => { const l = flat(n); return l.length === 1 && (l[0].k === 'letter' || l[0].k === 'num') && !l[0].sup; };
const intOf = n => { const l = flat(n); return l.length === 1 && l[0].k === 'num' && /^\d+$/.test(l[0].v) && !l[0].sup && !l[0].sub ? +l[0].v : null; };
const ORD = { 2: ['вторая', 'вторых'], 3: ['третья', 'третьих'], 4: ['четвёртая', 'четвёртых'], 5: ['пятая', 'пятых'], 6: ['шестая', 'шестых'], 8: ['восьмая', 'восьмых'] };

function letter(n) {
  if (n.greek) {
    const w = GREEK[n.v.toLowerCase()] || n.v;
    return n.v[0] !== n.v[0].toLowerCase() && n.v !== 'Delta' ? w + ' большое' : w;
  }
  const low = n.v.toLowerCase(), w = LATIN[low];
  return n.v === low ? w : w + ' большое';
}

function say(list) {
  const out = []; let prevOperand = false, barOpen = false;
  for (let idx = 0; idx < list.length; idx++) {
    let n = list[idx]; const next = list[idx + 1];
    const closing = n.k === 'close' || (n.k === 'bar' && barOpen);
    const operand = !['op', 'punct', 'close'].includes(n.k) && !closing && !n.post;
    const isD = n.k === 'letter' && n.v === 'd' && next && (next.k === 'letter' || next.k === 'vec');
    if (prevOperand && operand && n.k !== 'big') out.push(isD ? ',' : 'умножить на');
    let w = '', glue = !!n.glue;
    switch (n.k) {
      case 'letter': w = letter(n); if (isD || (n.v === 'Delta' && next)) glue = true; break;
      case 'num': w = n.v; break;
      case 'op': w = n.v; break;
      case 'punct': w = n.v; break;
      case 'text': w = n.v; break;
      case 'func': {
        glue = true;
        const at = n.sub && (FUNCS[n.v] === 'вычет' ? ' в точке ' : n.v === 'lim' ? ' при ' : '');
        if (at) { w = FUNCS[n.v] + at + say(flat(n.sub)) + ','; n = { ...n, sub: null }; }
        else w = FUNCS[n.v] + (next && next.k === 'open' ? ' от' : '');
        break;
      }
      case 'open': w = 'скобка открывается,'; glue = true; break;
      case 'close': w = ', скобка закрывается'; break;
      case 'bar': w = barOpen ? ', конец модуля' : 'модуль'; glue = !barOpen; barOpen = !barOpen; break;
      case 'group': w = say(n.body); break;
      case 'vec': w = 'вектор ' + say(flat(n.body)); break;
      case 'word': w = n.v === 'с чертой' ? say(flat(n.body)) + ' с чертой' : n.v + ' ' + say(flat(n.body)); break;
      case 'sqrt': {
        const name = !n.n ? 'корень' : 'корень степени ' + say(n.n);
        w = simple(n.body) ? name + ' из ' + say(flat(n.body))
          : `${name}. Под корнем: ${say(flat(n.body))}. Корень окончен.`;
        break;
      }
      case 'frac': {
        const a = intOf(n.num), b = intOf(n.den);
        if (a !== null && b !== null && ORD[b] && a < 20) w = (a === 1 ? 'одна' : a === 2 ? 'две' : a) + ' ' + ORD[b][a === 1 ? 0 : 1];
        else w = `Дробь. Числитель: ${say(flat(n.num))}. Знаменатель: ${say(flat(n.den))}. Дробь окончена.`;
        break;
      }
      case 'big': {
        w = n.v;
        if (n.sub) w += (/контуру/.test(n.v) ? ' ' : ' от ') + say(flat(n.sub));
        if (n.sup) w += ' до ' + say(flat(n.sup)) + ',';
        w += n.sub || n.v === 'сумма' ? '' : ' от'; glue = true;
        break;
      }
    }
    if (n.k !== 'big') {
      if (n.sub) {
        const v = say(flat(n.sub));
        w += v === '0' ? ' нулевое' : ' ' + v;
      }
      if (n.sup) {
        let v = say(flat(n.sup)); const p = intOf(n.sup), l = flat(n.sup);
        const slash = l.length === 3 && l[0].k === 'num' && l[1].v === OPS['/'] && l[2].k === 'num' && ORD[l[2].v] && +l[0].v < 20;
        if (slash) v = l[0].v + ' ' + ORD[l[2].v][l[0].v === '1' ? 0 : 1];
        if (p === 2) w += ' в квадрате';
        else if (p === 3) w += ' в кубе';
        else if (v === 'градусов' || v === 'штрих') w += ' ' + v;
        else {
          const fr = slash || l.length === 1 && l[0].k === 'frac' && intOf(l[0].num) !== null && intOf(l[0].den) !== null;
          w += ' в степени ' + v + (simple(n.sup) || fr || (l.length === 2 && l[0].k === 'op' && simple(l[1])) ? '' : ', конец степени');
        }
      }
    }
    if (w) out.push(w);
    prevOperand = (operand && !glue) || closing;
    const a = list[idx + 2];
    if (n.k === 'letter' && !n.sup && next && next.k === 'open' && a && a.k === 'letter' && a.v === 't' && list[idx + 3] && list[idx + 3].k === 'close' && !list[idx + 3].sup) {
      out.push('от ' + letter(a)); idx += 3; prevOperand = true;
    }
  }
  return out.join(' ');
}

const tidy = s => s.replace(/\s+([,.:])/g, '$1').replace(/([.:])[,.]+/g, '$1').replace(/,([,.])/g, '$1').replace(/\s{2,}/g, ' ').trim();

const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$]+?)\$/g;

const ENV = /\\begin\{(\w+\*?)\}(?:\{[^{}]*\})?([\s\S]*?)\\end\{\1\}/g;
const sayTex = tex => say(parse(tokenize(tex)));
// Формула целиком. Фигурную скобку с несколькими случаями читаем по строкам: «значение, при условии».
function sayMath(tex) {
  const parts = tex.split(ENV); // до, имя, содержимое, между, имя, содержимое, …, после
  let out = sayTex(parts[0]);
  for (let i = 1; i < parts.length; i += 3) {
    const cases = parts[i] === 'cases';
    const rows = parts[i + 1].split(/\\\\(?:\[[^\]]*\])?/).filter(r => r.trim()).map(r => {
      if (!cases) return sayTex(r.replace(/&/g, ' '));
      const [value, ...cond] = r.split('&'), when = cond.join(' ').replace(/\\text\{\s*(при|если)\s*\}|^\s*(при|если)\s/g, ' ').trim();
      return sayTex(value.replace(/[,;.]\s*$/, '')) + (when ? ', при ' + sayTex(when.replace(/[,;.]\s*$/, '')) : '');
    });
    out += (cases ? ' система. ' : ' ') + rows.join('. ') + (cases ? '. Конец системы. ' : '. ') + sayTex(parts[i + 2]);
  }
  return out;
}

function toSpeech(text) {
  let src = text.replace(/```\w*/g, '').replace(/[*#`]/g, '').replace(/\r/g, '');
  // формулу, растянутую на несколько строк, собираем в одну, иначе она развалится
  const join = m => m.replace(/\n+/g, ' ');
  src = src.replace(MATH, join).replace(ENV, join);
  // условия задач не диктуем
  src = src.split('\n').filter(l => !/^\s*(условие|дано|схема|найти)\s*[:.]/i.test(l)).join('\n');
  // строка с командами LaTeX без долларов тоже формула
  src = src.split('\n').map(l => !/[$]|\\\[|\\\(/.test(l) && /\\[a-zA-Z]+|[_^]/.test(l) && !/[а-яё]{3,}/i.test(l.replace(/\\text\{[^}]*\}/g, '')) ? '$' + l + '$' : l).join('\n');
  src = src.replace(MATH, (...m) => ' ' + sayMath(m[1] || m[2] || m[3] || m[4]) + '. ');
  src = src.replace(/(?<![a-zA-Zа-яё])ln(?![a-zA-Zа-яё])/g, 'натуральный логарифм');
  return src.split('\n').map(tidy).map(l => l.replace(/^[.,]\s*/, '')).filter(Boolean).join('\n');
}

if (typeof module !== 'undefined') module.exports = { toSpeech };
else window.toSpeech = toSpeech;
})();
