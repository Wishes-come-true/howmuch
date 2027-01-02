/* 자유 체험 앱. 화면마다 HTML 문자열을 만들고, 버튼은 data-a(동작)와 data-v(값)로 한곳에서 처리한다. */
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const stage = $('#stage'), view = $('#view'), layer = $('#layer'), toastEl = $('#toast');
const MISS = 'carrotbag:gmarket'; // 가격을 못 가져온 예로 보여줄 상품과 판매처
const S = {
    reg: ['emart', 'homeplus', 'gmarket', 'coupang', 'lotte'], pick: null,
    cart: [['carrot', 'coupang'], ['beef', 'coupang'], ['pork', 'emart'], ['tomato', 'emart'], ['onion', 'lotte']].map(([item, store]) => ({ item, store })),
    asked: ['당근', '안동 사과', '돼지고기', '대파'],
    seen: [['오늘', 'washed', 'coupang'], ['3일 전', 'carrotbag', 'emart'], ['3일 전', 'apple', 'coupang'], ['지난주', 'pork', 'emart'], ['지난주', 'beef', 'coupang']],
    done: [['3일 전', 'coupang', 2, 14480, 2540], ['지난주', 'emart', 3, 24980, 3120]], // 날짜, 판매처, 개수, 금액, 절약
    filter: { store: [], ship: [], from: [] }, sort: '인기순', open: [], scans: 0, agree: [], by: 'kakao',
    cam: false, app: false, out: [], check: null, checks: 0, rest: '', // 카메라 허용, 앱 설치, 품절(상품:판매처), 재고 확인 중, 확인한 횟수, 방금 품절이나 가격 변경을 알린 판매처
    up: {}, miss: [MISS], retry: '', away: '', // 오른 금액(상품:판매처), 가격을 못 가져온 곳, 다시 가져오는 중인 곳, 로그아웃한 계정
};
let stack = [], sheet = null, pane = null, wait = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, smooth = calm ? 'auto' : 'smooth';

/* ---------- 계산 ---------- */
const item = id => ITEMS.find(i => i.id === id), goods = (it, store) => it.price[ORDER.indexOf(store)] + (S.up[`${it.id}:${store}`] || 0);
const fee = store => +(STORES[store].shipText.match(/([\d,]+)원/)?.[1].replace(',', '') || 0); // 배송비 금액은 data.js의 안내 문구에서 읽는다
const priceOf = (it, store) => goods(it, store) + fee(store); // 비교하는 모든 가격은 배송비를 더한 금액이다
const won = n => Math.abs(n).toLocaleString('ko-KR');
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const full = it => `${it.name} ${it.unit}`;
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xac00 ? ((c - 0xac00) % 28 ? a : b) : /[lmng]$/i.test(w) ? a : b); };
const gone = (id, store) => S.out.includes(`${id}:${store}`);
const lost = (id, store) => S.miss.includes(`${id}:${store}`), bad = (id, store) => lost(id, store) ? 2 : gone(id, store) ? 1 : 0; // 1 품절, 2 가격을 확인하지 못함
/* 싼 곳부터. 품절인 곳과 가격을 확인하지 못한 곳은 맨 뒤로 보내 어디에서도 추천되지 않게 한다 */
const ranked = (it, only = S.reg) => only.map(store => ({ store, price: priceOf(it, store) })).sort((a, b) => bad(it.id, a.store) - bad(it.id, b.store) || a.price - b.price);
/* 다른 등록 판매처 평균보다 얼마나 싼지(10원 단위). 비교할 곳이 없으면 0, 비싸면 음수. id를 주면 그 상품을 견줄 수 없는 곳은 평균에서 뺀다 */
function less(store, cost, id) {
    const rest = S.reg.filter(s => s !== store && !bad(id, s));
    return rest.length ? Math.round((rest.reduce((n, s) => n + cost(s), 0) / rest.length - cost(store)) / 10) * 10 : 0;
}
const rivals = (it, list, o) => list.filter(x => x !== o && !bad(it.id, x.store)); // 견줄 수 있는 다른 판매처
const saved = (it, store) => less(store, s => priceOf(it, s), it.id);
const sold = rows => rows.length > 0 && rows.every(c => gone(c.item, c.store)); // 담은 상품이 모두 품절
/* 장바구니에서는 상품 값에 판매처마다 배송비를 한 번만 더한다 */
function total(rows) {
    const live = rows.filter(c => !gone(c.item, c.store)), t = { pay: 0, save: 0 };
    for (const c of live) { t.pay += goods(item(c.item), c.store); t.save += less(c.store, s => goods(item(c.item), s), c.item); }
    for (const s of new Set(live.map(c => c.store))) { t.pay += fee(s); t.save += less(s, fee); }
    return t;
}
const saveText = n => !n ? '평균 가격이에요' : n > 0 ? `${won(n)}원 절약 중!` : `평균보다 ${won(n)}원 비싸요`;
function match(q) {
    const words = q.trim().split(/\s+/).filter(Boolean);
    return ITEMS.filter(i => { const hay = [i.from, i.name, i.unit, i.cat, i.words].join(' '), flat = hay.replace(/\s/g, ''); return words.every(w => flat.includes(w)); });
}
function results(p) {
    const f = S.filter, inFilter = s => (!f.store.length || f.store.includes(s)) && f.ship.every(t => STORES[s].tags.includes(t));
    const sorts = { 인기순: (a, b) => b.it.pop - a.it.pop, 추천순: (a, b) => b.save / b.price - a.save / a.price, 최저가순: (a, b) => a.price - b.price, '구매 많은 순': (a, b) => b.it.sold - a.it.sold };
    return (p.season ? ITEMS.filter(i => i.season) : match(p.q))
        .filter(i => !f.from.length || f.from.includes(i.from))
        .map(it => ({ it, ...ranked(it, S.reg.filter(inFilter))[0] })).filter(r => r.store)
        .map(r => lost(r.it.id, r.store) ? { ...r, price: Infinity, save: 0 } : { ...r, save: saved(r.it, r.store) }).sort(sorts[S.sort]); // 모르는 가격은 맨 뒤로
}
const filterOn = () => Object.values(S.filter).some(a => a.length);

/* ---------- 조각 ---------- */
const ic = (n, size = 24, turn = 0) => `<i class="i" style="--i:url(${n}.svg);width:${size}px;height:${size}px${turn ? `;rotate:${turn}deg` : ''}"></i>`;
/* 정사각형이 아닌 그림의 높이/너비. 높이를 미리 잡아 그림이 늦게 떠도 아래가 밀리지 않는다 */
const RATIO = { 'basket.webp': 0.722, 'coupon.webp': 0.909, 'done.webp': 0.75, 'logo.webp': 0.236, 'on1.webp': 0.945, 'on2.webp': 0.97, 'on3.webp': 0.97 };
const img = (n, w, cls = '', alt = '') => `<img src="${n}" alt="${alt}" width="${w}" height="${Math.round(w * (RATIO[n] || 1))}" decoding="sync"${cls ? ` class="${cls}"` : ''}>`;
const num = n => `<span data-n="${Math.abs(n)}">${won(n)}</span>`; // 값이 바뀌면 숫자가 이어서 움직인다
const logo = (s, w = 40) => img(`s-${s}.webp`, w, 'logo');
const pic = it => `<img class="item${it.cover ? ' cover' : ''}" src="${it.img}.webp" alt="" decoding="sync">`;
const next = ic('chev', 14, 180);
const btn = (a, v, body, cls = '', more = '') => `<button type="button" data-a="${a}" data-v="${v}"${cls ? ` class="${cls}"` : ''} ${more}>${body}</button>`;
const xBtn = (a = 'close', cls = '') => btn(a, '', ic('close', 40), `icon ${cls}`, 'aria-label="닫기"');
const back = btn('back', '', ic('chev', 22), 'icon', 'aria-label="뒤로"');
const head = (t, right = '') => `<div class="head">${back}<h1>${t}</h1>${right}</div>`;
const brand = `<div class="brand">${btn('tab', 'home', img('logo.webp', 108, '', '그래서 얼마야'))}${btn('go', 'menu', img('menu.svg', 26), 'icon', 'aria-label="메뉴"')}</div>`;
const input = (q, hint) => `<form class="search">${ic('search', 26)}<input name="q" value="${esc(q)}" placeholder="${hint}" aria-label="${hint}" autocomplete="off" enterkeyhint="search"></form>`;
const pressed = on => `aria-pressed="${on}"`;
const nav = (now, bubble = '') => `<nav class="nav">${[['home', '홈'], ['scan', '가격스캔'], ['cart', '장바구니']].map(([k, t]) => {
    const icon = { home: 'home', scan: 'camera', cart: 'bag' }[k], on = k === now;
    return btn('tab', k, `${img(`${icon}${on ? '-on' : ''}.svg`, 28)}${t}${k === 'cart' && S.cart.length ? `<em>${S.cart.length}</em>` : ''}`, '', on ? 'aria-current="page"' : '');
}).join('')}${bubble}</nav>`;
const PERK = { 최저가: ['fire.svg', '오늘 최저가'], 인기: ['star.svg', '인기상품'], 무료배송: ['truck.svg', '무료배송'], 배송비: ['truck.svg', '배송비 포함'], 오늘도착: ['truck.svg', '오늘도착'], 새벽배송: ['truck.svg', '새벽배송'], 쿠폰적립: ['coupon.webp', '쿠폰적립'], 포인트적립: ['coupon.webp', '포인트적립'] };
const perks = (it, store, rank) => [...(rank ? [] : ['최저가']), ...(it.pop > 80 && rank < 2 ? ['인기'] : []), ...(fee(store) ? ['배송비'] : []), ...STORES[store].tags].slice(0, 3).map(k => `<span>${img(PERK[k][0], 17)}${PERK[k][1]}</span>`).join('');
const legend = (rank, no) => no ? `<span class="legend" data-k="legend"><span class="faint">${no > 1 ? '확인 못함' : '품절'}</span></span>` : `<span class="legend" data-k="legend">${rank < 3 ? img(`m${rank + 1}.webp`, 22) : `${rank + 1}등`}<span class="${rank < 3 ? 'green' : 'red'}">${rank ? (rank < 3 ? '무난한 판매처' : '아쉬운 판매처') : '오늘의 최저가'}</span></span>`;
const dots = (n, now = 0) => `<div class="dots">${Array.from({ length: n }, (_, i) => `<button type="button" data-a="dot" data-v="${i}" aria-label="${i + 1}번째 보기"${i === now ? ' aria-current="true"' : ''}></button>`).join('')}</div>`;
const card = r => { const out = bad(r.it.id, r.store); return btn('item', `${r.it.id}:${r.store}`, `<span class="photo">${pic(r.it)}${logo(r.store, 36)}</span><small>${STORES[r.store].label}</small>${r.it.from} ${full(r.it)}<br><span class="price">${out ? ['품절', '확인 못함'][out - 1] : `${won(r.price)}<i>원</i>`}</span>
    <span class="tags">${!out && r.store === ranked(r.it)[0].store && r.save > 0 ? '<span class="ok">AI 추천</span>' : ''}<span>${fee(r.store) ? '배송비 포함' : STORES[r.store].tags[0]}</span></span>`, 'card', `data-k="c-${r.it.id}"`); };
const again = (id, store) => S.retry === `${id}:${store}` ? '<span class="again"><i class="spin"></i></span>' : btn('retry', `${id}:${store}`, '다시 시도', 'again', `aria-label="${STORES[store].name} 가격 다시 시도"`);
const gray = (w, h, r = 6) => `<i class="gray" style="width:${w}px;height:${h}px;border-radius:${r}px"></i>`; // 불러오는 동안 내용이 나올 자리
const offnet = () => `<div class="empty" data-k="net"><i class="bang">!</i><b>인터넷 연결을 확인해주세요</b>연결되면 이어서 볼 수 있어요${btn('reload', '', '다시 시도하기', 'main')}</div>`;
const ASK = { stock: '재고를 다시 확인해주세요', net: '인터넷 연결을 확인해주세요' };
const recommend = `<p class="label">이런 상품은 어떠세요?</p><div class="grid">`;

function line(c) { // 장바구니 상품 한 줄
    const it = item(c.item), v = less(c.store, s => goods(it, s), it.id), out = gone(it.id, c.store), busy = !out && S.check?.store === c.store && (!S.check.item || S.check.item === it.id);
    const [cls, note] = out ? ['faint', '다른 판매처를 확인해주세요'] : busy ? ['faint', '<i class="spin"></i>재고 확인 중이에요'] : c.ask ? ['red', `<i class="bang">!</i>${ASK[c.ask]}`] : c.up ? ['red', `담을 때보다 ${won(c.up)}원 올랐어요`] : [v < 0 ? 'red' : '', v ? `다른 곳보다 ${won(v)}원 ${v < 0 ? '비싸요' : '절약 중!'}` : saveText(0)];
    return `<div class="line${out ? ' gone' : ''}" data-k="l-${it.id}" data-fold>${btn('item', it.id, pic(it), 'photo thumb', `aria-label="${full(it)} 보기"`)}<div class="grow"><span>${it.from} ${full(it)}</span><span class="price">${out ? '품절' : `${won(goods(it, c.store))}<i>원</i>`}</span><small data-f class="${cls}">${note}</small>${c.ask && !busy ? `<div class="mini">${btn('remove', it.id, '장바구니에서 빼기')}${btn('recheck', it.id, '다시 확인하기')}</div>` : ''}</div>${btn('remove', it.id, ic('close', 30), 'icon', `aria-label="${full(it)} 삭제"`)}</div>`;
}

/* ---------- 화면 ---------- */
const V = {
    home() {
        const t = total(S.cart), say = !S.cart.length ? ['장바구니가', '비어 있어요', '담으러 가기', 'green'] : sold(S.cart) ? ['담은 상품이', '모두 품절이에요', '장바구니 보기', 'faint'] : ['지금 장바구니에서', saveText(t.save), '바로 구매하기', t.save < 0 ? 'red' : 'green'];
        return `<div class="scroll home">${brand}<div class="pad"><div class="hero"><h1>식재료 최저가를<br><em>한 번에 비교해요</em></h1><p>쿠팡, 이마트 등의 가격을 한 번에!</p></div>
            ${btn('go', 'search', `${ic('search', 26)}구매하실 식재료를 검색해보세요`, 'search line')}
            <div class="chips" style="margin-top:24px">${btn('list', '인기상품', `${img('star.svg', 20)}인기상품`, 'chip')}${btn('list', '오늘 최저가', `${img('fire.svg', 20)}오늘 최저가`, 'chip')}${btn('list', '제철 식재료', `${img('leaf.svg', 20)}제철 식재료`, 'chip')}</div>
            ${btn('tab', 'cart', `${img('basket.webp', 163)}<b>${say[0]}</b><b class="${say[3]}">${say[1]}</b><span class="faint">${say[2]} ${next}</span>`, 'banner')}</div></div>
            ${nav('home', btn('tab', 'scan', `${img('won.svg', 20)}식재료를 찍어 한눈에 가격을 비교해보세요`, 'bubble'))}`;
    },
    search: p => `<div class="searchbar">${back}${input(p.q || '', '구매하실 식재료를 검색해보세요')}</div><div class="scroll pad" id="hints">${hints(p.q || '')}</div>`,
    results(p) {
        const rows = results(p), any = p.season || match(p.q).length, { load } = top_();
        const top = `${brand}<div class="pad">${btn('go', 'search', `${ic('search', 26)}${esc(p.title ? '구매하실 식재료를 검색해보세요' : p.q)}`, 'search line')}`, title = `<h1>${p.title || `“${esc(p.q)}” 검색 결과`}</h1>`;
        if (load) return `<div class="scroll">${top}${load === 'net' ? offnet() : `<div role="status" aria-label="상품을 불러오고 있어요"><div class="count">${title}${gray(28, 18)}</div><div class="sorts">${[72, 72, 84, 104].map(w => gray(w, 36, 18)).join('')}</div><div class="grid">${`<div class="card">${gray(175, 134, 16)}${gray(84, 14)}${gray(140, 16)}${gray(96, 24)}</div>`.repeat(6)}</div></div>`}</div></div>${nav('home')}`;
        return `<div class="scroll">${top}
            <div class="count">${title}<span class="sub">${rows.length}개</span>${any ? btn('sheet', 'filter', '<svg width="18" height="14" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M0 3.5h9M14 3.5h4M0 10.5h3M8 10.5h10"/><circle cx="11.5" cy="3.5" r="2.4"/><circle cx="5.5" cy="10.5" r="2.4"/></svg>상세조건', filterOn() ? 'green' : '') : ''}</div>
            ${any ? `<div class="sorts drag" data-k="sorts">${['인기순', '추천순', '최저가순', '구매 많은 순'].map(s => btn('sort', s, s, 'pill', pressed(s === S.sort))).join('')}</div>` : ''}
            ${rows.length ? `<div class="grid" data-k="grid">${rows.map(card).join('')}</div>` : any ? `<div class="empty" data-k="none"><b>조건에 맞는 상품이 없어요</b>다른 조건을 골라주세요${btn('clear', '', '조건 초기화', 'main')}</div>`
                : `<div class="empty"><b>체험판에는 없는 상품이에요</b>당근, 사과, 돼지고기는 바로 볼 수 있어요</div>${recommend}${ITEMS.slice(0, 4).map(it => card({ it, ...ranked(it)[0], save: 1 })).join('')}</div>`}</div></div>${nav('home')}`;
    },
    detail(p) {
        const it = item(p.id), list = ranked(it), { load } = top_(), first = bad(it.id, list[0].store), top = head('최저가 비교', btn('sheet', 'share', img('share.svg', 40), 'icon', `aria-label="공유"${load ? ' disabled' : ''}`));
        if (load === 'net') return `${top}<div class="scroll">${offnet()}</div>`;
        if (load) return `${top}<div class="scroll" role="status" aria-label="가격을 불러오고 있어요"><div class="lead">${gray(127, 118, 16)}<div>${gray(44, 16)}${gray(128, 24)}${gray(172, 28)}</div></div>
            <div class="offers"><div class="offer wait"><i></i><div>${gray(40, 40, 20)}<div>${gray(92, 14)}${gray(116, 16)}</div><div class="r">${gray(84, 24)}</div></div><div class="perks">${gray(76, 16).repeat(3)}</div></div></div><div class="dots" style="height:42px"></div>
            <div class="compare wait"><div>${gray(132, 18)}${`<dl>${gray(48, 16)}${gray(172, 16)}</dl>`.repeat(3)}</div><div class="robot">${gray(44, 44, 22)}<span>${gray(92, 16)}${gray(220, 14)}</span></div></div></div><div class="foot">${btn('sheet', 'seller', '가격을 불러오고 있어요', 'main', 'disabled')}</div>`;
        return `${top}<div class="scroll"><div class="lead">${pic(it)}<div><p class="faint">${it.from}</p><h2>${josa(full(it), '은', '는')}</h2><p>${first ? ['지금은 품절이에요', '가격을 확인하지<br>못했어요'][first - 1] : `${josa(STORES[list[0].store].name, '이', '가')} ${p.from && p.from !== list[0].store ? '더 ' : ''}저렴해요`}</p></div></div>
            <div class="offers drag" data-carousel>${list.map((o, i) => { const s = saved(it, o.store), out = gone(it.id, o.store); if (lost(it.id, o.store)) return `<div class="offer bad">${legend(i, 2)}<div>${logo(o.store)}<div><small class="faint">가격을 확인하지 못했어요</small><b>${STORES[o.store].label}</b></div><div class="r">${again(it.id, o.store)}</div></div></div>`; return `<div class="offer${i > 2 || out ? ' bad' : ''}">${legend(i, out)}<div>${logo(o.store)}<div><small class="${i || out ? 'faint' : 'green'}">${out ? '지금은 품절이에요' : i ? (i < 3 ? '구매하기 무난해요' : '조금 아쉬워요') : '가장 추천해요!'}</small><b>${STORES[o.store].label}</b></div><div class="r">${!out && rivals(it, list, o).length ? `<small class="${s < 0 ? 'red' : 'green'}">${s ? (s < 0 ? `+${won(s)}원 손해` : `-${won(s)}원 절약`) : '평균 가격'}</small>` : ''}<span class="price">${won(o.price)}<i>원</i></span></div></div><div class="perks">${perks(it, o.store, out ? 9 : i)}</div></div>`; }).join('')}
            ${btn('go', 'stores', '<i>+</i>비교할 판매처 추가하기', 'offer add')}</div>${dots(list.length + 1, p.at || 0)}
            <div class="compare" id="compare">${compare(it, list, p.at || 0)}</div></div><div class="foot">${btn('sheet', 'seller', '장바구니 담아보기', 'main')}</div>`;
    },
    radar(p) {
        const it = item(p.id), all = ranked(it), known = all.filter(x => !lost(it.id, x.store)), list = known.length ? known : all, o = list.find(x => x.store === p.store) || list[0], rank = list.indexOf(o), s = STORES[o.store];
        const say = gone(it.id, o.store) ? '지금은 품절이에요' : rank ? (rank < 3 ? `${josa(s.name, '은', '는')} 무난한 선택이에요` : `최저가보다 ${won(o.price - list[0].price)}원 비싸요`) : `지금 ${josa(s.name, '은', '는')} 가장 합리적인 선택!`;
        return `${head('오늘의 최저가 비교', btn('sheet', 'share', img('share.svg', 40), 'icon', 'aria-label="공유"'))}<div class="scroll" style="padding-bottom:44px"><div class="sorts drag" style="margin:0;padding-block:16px 0">${list.map(x => btn('radar', x.store, STORES[x.store].name, 'pill', pressed(x === o))).join('')}</div>
            <div class="legend2"><span><svg width="24" height="24"><polygon points="12,2 22.5,9.6 18.5,22 5.5,22 1.5,9.6" fill="#15a14222" stroke="#15a142"/></svg>현재 판매처</span><span><svg width="24" height="24"><polygon points="12,2 22.5,9.6 18.5,22 5.5,22 1.5,9.6" fill="none" stroke="#555" stroke-dasharray="2 2"/></svg>다른 판매처 평균</span></div>
            ${radar(it, list, o)}<div class="say"><div><p class="sub" data-f>${s.label}${fee(o.store) ? ', 배송비 포함' : ''}</p><p><b style="font-size:18px">${num(o.price)}원</b></p><span data-f class="${rank > 2 ? 'red' : 'green'}">${say}</span></div>${img('robot.svg', 60)}</div></div>
            <div class="foot"><p class="bubble">지금 마음에 드는 식재료를 바로 담아보세요!</p>${btn('sheet', 'seller', '장바구니 담아보기', 'main')}</div>`;
    },
    cart() {
        const t = total(S.cart), stores = ORDER.filter(s => S.cart.some(c => c.store === s));
        return `<div class="carthead"><h1>장바구니</h1>${btn('go', 'recent', `최근 본 상품 ${ic('undo', 20)}`)}</div><div class="scroll cart pad">${stores.length ? `<div class="sum" data-k="sum" data-fold><div>${img('coin.webp', 48)}${img('coin.webp', 72)}<b style="font-size:18px">지금 장바구니에서</b><br>${t.save > 0 ? `<strong class="green">${num(t.save)}</strong> <b class="green">원 절약 중!</b>` : `<b class="${sold(S.cart) ? 'faint' : t.save < 0 ? 'red' : 'green'}" style="font-size:20px">${sold(S.cart) ? '모두 품절이에요' : saveText(t.save)}</b>`}</div>
            <ul><li><small>총 절약 금액</small>${t.save < 0 ? '-' : ''}${num(t.save)}원</li><li><small>나의 총 금액</small>${num(t.pay)}원</li><li><small>평균 결제 금액</small>${num(t.pay + t.save)}원</li></ul></div>
            ${stores.map(s => { const rows = S.cart.filter(c => c.store === s), g = total(rows), open = S.open.includes(s), none = sold(rows), busy = S.check?.store === s, ship = less(s, fee); return `<section class="group" data-k="g-${s}" data-fold>${btn('open', s, `${logo(s, 34)}<span class="grow"><b>${STORES[s].name}</b><small data-f${g.save < 0 ? ' class="red"' : ''}>${none ? '다른 판매처를 확인해주세요' : saveText(g.save)}</small></span><b>${num(g.pay)}원</b>${ic('chev', 16, open ? 90 : -90)}`, '', `aria-expanded="${open}"`)}${open ? `<div data-k="in" data-fold><div class="bar"><b>${rows.length}개의 상품 등록 중</b>${btn('drop', s, `전체 삭제${ic('close', 28)}`)}</div>${rows.map(line).join('')}${none ? '' : `<div class="ship" data-k="ship" data-fold><span>배송비</span><span><b>${fee(s) ? `${won(fee(s))}원` : '무료'}</b>${ship ? `<small data-f${ship < 0 ? ' class="red"' : ''}>다른 곳보다 ${won(ship)}원 ${ship < 0 ? '비싸요' : '절약 중!'}</small>` : ''}</span></div>`}${btn('check', s, busy ? '재고를 확인하고 있어요' : '이대로 장보러 갈게요', 'main', busy || none || rows.some(c => c.ask) ? 'disabled' : '')}<p class="soldnote">판매처로 이동하는 사이<br>상품이 품절될 수 있어요</p>${btn('open', s, `접기 ${ic('chev', 14, 90)}`, 'fold')}</div>` : ''}</section>`; }).join('')}`
            : `<div class="empty" data-k="none"><b>장바구니가 비어 있어요</b>비교하고 마음에 드는 상품을 담아보세요${btn('list', '인기상품', '인기상품 보기', 'main')}</div>`}</div>${nav('cart')}`;
    },
    recent(p) {
        const tab = p.tab || '전체', rows = S.seen.filter(([, id]) => tab === '전체' || item(id).cat === tab);
        return `${head('최근 본 상품')}<div class="tabs">${['전체', '채소', '과일', '수산', '정육'].map(t => btn('seen', t, t, '', pressed(t === tab))).join('')}</div><div class="scroll pad" data-k="t-${tab}">${rows.length ? [...new Set(rows.map(r => r[0]))].map(d => `<div class="day"><h2>${d}</h2>${rows.filter(r => r[0] === d).map(([, id, s]) => btn('item', id, `<span class="photo thumb">${pic(item(id))}</span><span><small>${STORES[s].label}</small><span>${item(id).from} ${full(item(id))}</span><b>${lost(id, s) ? '가격 확인 못함' : `${won(priceOf(item(id), s))}원`}</b></span>`)).join('')}</div>`).join('') : '<div class="empty"><b>최근 본 상품이 없어요</b></div>'}</div>`;
    },
    menu(p) {
        const cat = p.cat || '과일', it = ITEMS.find(i => i.cat === cat);
        return `<div style="padding:18px 20px 16px">${xBtn('back')}<div style="display:flex;justify-content:space-between;margin-top:8px"><h1 style="font-size:20px">카테고리</h1>${btn('go', 'my', `마이페이지 ${next}`)}</div></div><div class="menu"><div class="scroll">${Object.keys(CATEGORIES).map(c => btn('cat', c, c, '', pressed(c === cat))).join('')}</div>
            <div class="scroll" data-k="c-${cat}">${btn('find', it ? cat : '', `${it ? `<span class="photo">${pic(it)}</span>` : ''}<span class="grow">${cat} 전체보기</span>${next}`, '', it ? '' : `data-a="find" data-q="${cat}"`)}${CATEGORIES[cat].map(c => btn('find', c, c)).join('')}</div></div>`;
    },
    my() {
        const sum = S.done.reduce((t, d) => ({ pay: t.pay + d[3], save: t.save + d[4] }), { pay: 0, save: 0 });
        return `${head('마이페이지')}<div class="scroll"><div class="me">${img('robot.svg', 60)}<div class="grow"><h2>김지현님</h2><span class="sub" style="font-size:18px">오늘도 쉬운 장보기 되세요!</span></div>${btn('logout', '', `로그아웃 ${next}`)}</div>
            <div class="quick">${btn('go', 'stores', `<span class="green">${ic('bag', 27)}</span>판매처 설정`)}${btn('go', 'recent', `<span class="green">${ic('undo', 27)}</span>최근 본 상품`)}${btn('go', 'saved', `<span class="green">${ic('search', 27)}</span>절약내역`)}</div>
            <div class="rows">${['알림설정', '계정관리', '연결된 판매처 계정', '앱설정', '앱정보', '고객센터'].map(t => btn(t === '연결된 판매처 계정' ? 'go' : 'soon', t === '연결된 판매처 계정' ? 'stores' : t, `${t}${next}`)).join('')}</div>
            ${btn('go', 'saved', `<span class="grow"><b>이번 달 총 절약 현황</b><p>${!S.done.length ? '<span>아직 절약내역이 없어요</span>' : !sum.save ? `<span>${saveText(0)}</span>` : sum.save < 0 ? `<span class="red">평균보다 <span style="font-size:20px">${won(sum.save)}원</span> 더 썼어요</span>` : `<span class="green" style="font-size:20px">${won(sum.save)}원</span> <span>절약했어요!</span>`}</p><span class="faint">${S.done.length ? `총 ${won(sum.pay)}원어치 장을 봤어요` : '장을 보면 여기에 쌓여요'}</span></span>${img('coin.webp', 76)}`, 'month', 'style="width:362px"')}</div>`;
    },
    saved: () => `${head('절약내역')}<div class="scroll pad">${S.done.length ? '<p class="label">이번 달</p>' : '<div class="empty"><b>아직 절약내역이 없어요</b>장바구니에서 장을 보면 여기에 쌓여요</div>'}${S.done.map(([d, s, n, pay, save]) => `<div class="row">${logo(s)}<span class="grow"><small>${d}, 상품 ${n}개</small><b>${STORES[s].name}</b></span><span style="text-align:right"><b>${won(pay)}원</b><small class="${save < 0 ? 'red' : 'green'}">${save < 0 ? '+' : '-'}${won(save)}원</small></span></div>`).join('')}${S.done.length ? '<p class="faint" style="padding:20px 0;font-size:14px">장보기를 마쳤다고 알려주면 여기에 쌓여요</p>' : ''}</div>`,
    stores: () => `${head('판매처 설정')}<div class="scroll pad" style="padding-bottom:72px">${btn('go', 'addstore', `${ic('search', 26)}검색하여 추가해보세요`, 'search')}<h2 style="margin:36px 0 16px;font-size:19px">등록한 판매처</h2><div style="border-top:1px solid var(--line)">${S.reg.map(s => `<div class="row" data-k="r-${s}" data-fold>${logo(s)}<span class="grow"><small>${STORES[s].at}</small><b>${STORES[s].label}</b></span>${btn('unreg', s, '삭제하기', 'faint', `aria-label="${STORES[s].name} 삭제하기" style="padding:10px 0;font-size:14px"`)}</div>`).join('')}</div></div><div class="foot">${btn('regdone', '', `총 ${S.reg.length}개의 판매처 등록하기`, 'main')}</div>`,
    addstore: p => `<div class="searchbar">${back}${input('', p.off ? 'ex) 이마트 범계역점' : '판매처 이름을 검색해보세요')}</div><div class="scroll pad" id="hints">${storeHints('', p.off)}</div>`,

    /* 온보딩 */
    on: p => `<div class="scroll intro"><div class="slides drag" data-carousel data-step="402">${[['<span class="red">가격비교</span> 매번<br>번거로우셨나요?', '아.. 매번 살 때마다 너무 귀찮은데'], ['<span class="green">가격비교</span> 이제<br>한 번에 보여드려요', '한 번에 가장 괜찮은 걸 보여주네?'], ['<span class="green">비교와 구매</span> 이제<br>한 번에 해결해봐요', '장바구니에서 한 번에 이동할 수도 있네!']].map(([t, s], i) => `<section class="pad"><h1>${t}</h1><p>${s}</p>${img(`on${i + 1}.webp`, 402, 'slide')}</section>`).join('')}</div>${dots(3, p.at || 0)}</div><div class="foot">${onFoot(p.at || 0)}</div>`,
    login: () => `<div class="scroll pad intro"><div style="display:grid;justify-items:center;gap:20px;padding:150px 0 86px">${img('logo.webp', 170, '', '그래서 얼마야')}<div><h2 style="font-size:23px">한 번에 비교하는 장보기</h2><p class="faint" style="margin-top:6px;font-size:18px">지금 바로 가입하고 시작해요</p></div></div>
        ${btn('join', 'kakao', `${img('l-kakao.webp', 28)}카카오로 시작해요`, 'social', 'style="background:#fee500"')}${btn('join', 'naver', `${img('l-naver.webp', 28)}네이버로 시작해요`, 'social', 'style="background:#03c75a;color:#fff"')}${btn('join', 'google', `${img('l-google.webp', 28)}구글로 시작해요`, 'social', 'style="background:#f2f2f2"')}
        <div class="mail">${btn('soon', '이메일 로그인', '이메일로 로그인해요')}${btn('soon', '이메일 회원가입', '이메일로 회원가입해요')}</div></div>`,
    consent() {
        const one = i => `<div class="agree">${btn('agree', i, `<span class="tick"></span>${agreeText(i)}`, '', pressed(S.agree.includes(i)))}${btn('sheet', `term:${i}`, '보기', '', `aria-label="${agreeText(i)} 보기"`)}</div>`;
        return `${head(ACCOUNT[S.by][1])}<div class="scroll consent${S.by === 'kakao' ? '' : ' own'}"><div><div class="app">${img('logo.webp', 44)}<span><b style="font-size:18px">그래서 얼마야</b><br><small>한 번에 비교하는 장보기</small></span></div><div class="agree">${btn('agree', 'all', '<span class="tick"></span>전체 동의하기', 'all', pressed(S.agree.length === 4))}</div><p style="padding:0 20px 0 56px"><small>선택 항목은 동의하지 않아도 서비스를 이용할 수 있어요</small></p>
            <h3>${ACCOUNT[S.by][0]} 동의 항목</h3>${one(0)}<h3>그래서 얼마야 서비스 동의</h3>${one(1)}${one(2)}${one(3)}${btn('go', 'online', '동의하고 계속하기', 'kakao', [0, 1, 2].every(i => S.agree.includes(i)) ? '' : 'disabled')}</div></div>`;
    },
    online() {
        const n = S.pick.length, shown = ['coupang', 'emart', 'lotte', 'ssg', 'gmarket', 'kurly', 'oasis', 'homeplus'], more = S.pick.filter(s => !shown.includes(s)).length, tile = s => btn('tile', s, `${logo(s, 32)}${STORES[s].name}<span class="tick"></span>`, 'tile', pressed(S.pick.includes(s)));
        return `<div class="scroll pad intro"><h1>자주 쓰는 온라인<br>판매처를 선택해요</h1><p>선택하신 판매처별 가격을 비교해드려요</p><div class="tiles">${shown.map(tile).join('')}${btn('go', 'addstore', `<span style="display:grid;place-items:center;height:32px">${ic('search', 24)}</span>기타<span class="tick num">${more || ''}</span>`, 'tile', pressed(more > 0))}</div></div><div class="foot">${btn('go', 'offline', n ? `총 ${n}개의 판매처 선택` : '다음', 'main', n ? '' : 'disabled')}</div>`;
    },
    offline() {
        const mine = S.pick.filter(s => STORES[s].offline);
        return `<div class="scroll pad intro"><h1>자주 가는 오프라인<br>판매처를 추가해요</h1><p>선택하신 판매처별 가격을 비교해드려요</p><div style="padding-top:56px">${btn('go', 'addstore:off', `${ic('search', 26)}ex) 이마트 범계역점`, 'search')}</div><div style="padding-top:12px;text-align:left">${mine.map(s => `<div class="row" data-k="r-${s}" data-fold>${logo(s)}<span class="grow"><small>${STORES[s].at}</small><b>${STORES[s].label}</b></span>${btn('unreg', s, '삭제하기', 'faint', 'style="padding:10px 0;font-size:14px"')}</div>`).join('')}</div></div><div class="foot">${btn('go', 'welcome', mine.length ? `총 ${mine.length}개의 판매처 추가하기` : '다음', 'main', S.pick.length ? '' : 'disabled')}</div>`;
    },
    welcome: () => `<div class="scroll pad intro"><h1>이제 장보러<br><span class="green">떠나볼까요?</span></h1><p>판매처 ${S.pick.length}곳의 가격을 비교해드릴게요</p>${img('done.webp', 340, 'swell')}</div><div class="foot">${btn('finish', '', '시작하기', 'main')}</div>`,

    scan: () => `<img class="shot" src="scan.webp" alt=""><div class="shade"></div>${xBtn('leave', 'x')}<div class="aim"></div><p class="hint">식재료를 스캔하여 가격을 비교해보세요</p>${btn('shoot', '', '', 'shutter', 'aria-label="촬영"')}<div id="finding" role="status"></div>`,
};
const onFoot = n => (n < 2 ? btn('slide', n + 1, '다음', 'main') : btn('go', 'login', '시작하기', 'main')) + btn('go', 'login', '건너뛰기', `text${n < 2 ? '' : ' off'}`);
const ACCOUNT = { kakao: ['카카오', '카카오계정'], naver: ['네이버', '네이버 계정'], google: ['구글', '구글 계정'] };
const agreeText = i => [`[필수] ${ACCOUNT[S.by][0]} 개인정보 제3자 제공 동의`, '[필수] 이용약관', '[필수] 개인정보 수집 & 이용 동의', '[선택] 위치기반 서비스 이용약관 동의'][i];
const TERMS = [
    [['어떤 정보를 받나요?', '가입할 때 고른 계정의 이름과 이메일을 받아요'], ['어디에 쓰나요?', '회원을 확인하고 로그인을 이어가는 데 써요']],
    [['무엇을 이용하나요?', '등록한 판매처의 가격을 비교하고 장바구니에 담을 수 있어요'], ['알아두세요', '가격은 판매처 사정에 따라 달라질 수 있어요']],
    [['어떤 정보를 모으나요?', '등록한 판매처, 검색한 식재료, 장바구니에 담은 상품을 모아요'], ['어디에 쓰나요?', '나에게 맞는 가격 비교와 절약내역을 보여주는 데 써요']],
    [['언제 위치를 쓰나요?', '가까운 오프라인 판매처를 찾을 때만 써요'], ['동의하지 않으면요?', '판매처 이름을 직접 검색해서 추가할 수 있어요']],
];

function hints(q) {
    if (q.trim()) {
        const names = [...new Set(match(q).map(i => i.name))];
        return names.length ? names.map(n => btn('find', n, `${ic('search', 20)}<span class="grow">${n}</span>${next}`, 'row')).join('') : `<div class="empty"><b>체험판에는 없는 상품이에요</b>아래 상품으로 체험해보세요</div><div class="chips" style="justify-content:center">${popular()}</div>`;
    }
    const best = ITEMS.map(it => ({ it, ...ranked(it)[0] })).filter(r => !bad(r.it.id, r.store)).map(r => ({ ...r, s: saved(r.it, r.store) / r.price })).sort((a, b) => b.s - a.s)[0];
    return `${S.asked.length ? `<div class="label">내가 찾아봤던${btn('forget', '', '지우기')}</div><div class="chips">${S.asked.map(t => btn('find', esc(t), esc(t), 'chip')).join('')}</div>` : ''}<div class="label">지금 가장 인기 있는</div><div class="chips">${popular()}</div>
        ${btn('item', best.it.id, `${img('robot.svg', 44)}<span class="grow"><b><span class="green">AI 추천</span> 오늘의 최저가</b><small>${josa(best.it.name, '이', '가')} 가장 합리적이에요!</small></span>${next}`, 'ai')}`;
}
const popular = () => ['국내산 당근', '돼지고기', '우삼겹', '토마토', '대파', '가지', '파프리카'].map(t => btn('find', t, t, 'chip')).join('');
const meters = far => parseFloat(far) * (far.endsWith('km') ? 1000 : 1);
function storeHints(q, off) {
    const mine = S.pick || S.reg, w = q.replace(/\s/g, '').toLowerCase();
    const row = (s, at = STORES[s].at) => `<div class="row">${logo(s)}<span class="grow"><small>${at}</small><b>${STORES[s].label}</b></span>${mine.includes(s) ? '<span class="faint" style="font-size:14px">추가됨</span>' : btn('reg', s, `추가하기 ${next}`, '', `aria-label="${STORES[s].name} 추가하기" style="padding:10px 0;font-weight:600"`)}</div>`;
    if (off && !w) {
        const { load } = top_(), near = ORDER.filter(s => STORES[s].far).sort((a, b) => meters(STORES[a].far) - meters(STORES[b].far));
        const say = { wait: '<p class="near"><i class="spin"></i>가까운 매장을 찾고 있어요</p>', done: `<h2 class="near">가까운 매장 ${near.length}곳</h2>`, net: offnet() }[load] || '';
        return `${say ? '' : btn('near', '', `${ic('pin', 18)}가까운 매장 보기`, 'near')}<div role="status" data-k="near">${say}</div>${load === 'wait' ? `<div class="row" aria-hidden="true">${gray(40, 40, 20)}<span class="grow">${gray(140, 12)}${gray(104, 16)}</span>${gray(56, 16)}</div>`.repeat(5) : load === 'done' ? near.map(s => row(s, `${STORES[s].at}, ${STORES[s].far}`)).join('') : ''}`;
    }
    const rows = ORDER.filter(s => (!off || STORES[s].offline) && (STORES[s].name + STORES[s].label + STORES[s].at).replace(/\s/g, '').toLowerCase().includes(w)).sort((a, b) => mine.includes(a) - mine.includes(b));
    return rows.length ? rows.map(s => row(s)).join('') : '<div class="empty"><b>찾는 판매처가 없어요</b>쿠팡, 이마트처럼 검색해주세요</div>';
}
function compare(it, list, at) {
    const o = list[Math.min(at, list.length - 1)], s = STORES[o.store], v = saved(it, o.store), first = STORES[list[0].store], perk = list.find(x => STORES[x.store].benefit && !bad(it.id, x.store));
    const sum = list.length < 2 ? '판매처를 더 추가하면 비교해드릴게요' : gone(it.id, list[0].store) ? '지금은 등록한 판매처가 모두 품절이에요' : first.benefit || !perk ? `가격과 조건 모두 ${josa(first.name, '이', '가')} 가장 좋아요` : `${josa(first.name, '이', '가')} 가장 저렴하되, 적립을 원한다면 ${STORES[perk.store].name}에서!`;
    return `<div>${btn('radar', o.store, `<h3>오늘의 최저가 비교</h3><span class="faint">자세히 보기 ${ic('chev', 11, 180)}</span>`, 'more')}<dl><dt>가격</dt><dd data-f>${lost(it.id, o.store) ? '가격을 확인하지 못했어요' : gone(it.id, o.store) ? '지금은 품절이에요' : !rivals(it, list, o).length ? '비교할 다른 판매처가 없어요' : v ? `다른 판매처에 비해 <b>평균 ${won(v)}원 ${v < 0 ? '비싸' : '저렴해'}</b>요` : '다른 판매처 <b>평균 가격</b>과 같아요'}</dd></dl><dl><dt>배송비</dt><dd data-f>${fee(o.store) ? `<b>${won(fee(o.store))}원</b>을 더한 가격이에요` : s.shipText}</dd></dl><dl><dt>쿠폰/혜택</dt><dd data-f>${s.benefit || '쿠폰이나 다른 혜택은 없어요'}</dd></dl></div><div class="robot">${img('robot.svg', 44)}<span class="sub"><b>AI 한 줄 요약</b>${sum}</span></div>`;
}
const pt = (i, r) => { const a = (i * 72 - 90) * Math.PI / 180; return [181 + Math.cos(a) * 112 * r, 172 + Math.sin(a) * 112 * r].map(n => +n.toFixed(1)); };
const points = v => v.map((r, i) => pt(i, r)).join(' ');
function radar(it, list, o) {
    const lo = Math.min(...list.map(x => x.price)), hi = Math.max(...list.map(x => x.price)), scores = x => { const s = STORES[x.store]; return [hi > lo ? 0.35 + 0.6 * (hi - x.price) / (hi - lo) : 0.95, s.ship, s.point, s.vol, s.speed]; };
    const mine = scores(o), rest = rivals(it, list, o).map(scores), avg = rest.length ? mine.map((_, i) => rest.reduce((n, r) => n + r[i], 0) / rest.length) : null;
    const word = [['저렴함', '보통', '비쌈'], ['무료', '조건부 무료', '유료'], ['많음', '보통', '적음'], ['우수', '보통', '적음'], ['빠름', '보통', '느림']];
    const poly = (v, more) => `<polygon points="${points(v)}" ${more}/>`;
    const names = ['가격', '배송비', '적립혜택', '용량', '배송속도'], spot = [[181, 26], [324, 128], [272, 288], [90, 288], [38, 128]];
    return `<svg class="radar" data-v="${JSON.stringify([mine, avg])}" width="362" height="320" role="img" aria-label="${STORES[o.store].name}: ${names.map((n, i) => `${n} ${word[i][mine[i] >= 0.75 ? 0 : mine[i] >= 0.5 ? 1 : 2]}`).join(', ')}">${[1, 0.67, 0.33].map(r => poly(Array(5).fill(r), 'fill="none" stroke="#e6e6e6"')).join('')}${names.map((_, i) => `<path d="M181 172L${pt(i, 1)}" stroke="#ededed"/>`).join('')}
        ${poly(avg || [], 'class="avg" fill="none" stroke="#555" stroke-width="1.5" stroke-dasharray="4 4"')}${poly(mine, 'class="mine" fill="#15a14222" stroke="#15a142" stroke-width="1.5"')}${mine.map((r, i) => `<circle cx="${pt(i, r)[0]}" cy="${pt(i, r)[1]}" r="5" fill="#15a142"/>`).join('')}
        ${names.map((n, i) => `<text x="${spot[i][0]}" y="${spot[i][1]}">${n}<tspan class="w" x="${spot[i][0]}" dy="19">${word[i][mine[i] >= 0.75 ? 0 : mine[i] >= 0.5 ? 1 : 2]}</tspan></text>`).join('')}</svg>`;
}

/* ---------- 시트 ---------- */
const top_ = () => stack.at(-1);
const seller = () => { const t = top_(), it = item(t.p.id), list = ranked(it), s = t.name === 'radar' ? (list.find(o => o.store === t.p.store) || list[0]).store : list[Math.min(t.p.at || 0, list.length - 1)].store; return bad(it.id, s) ? list[0].store : s; };
/* 가운데 팝업. 버튼으로만 닫히고, Esc는 왼쪽 버튼과 같다 */
const pop = (title, sub, left, right) => ['', `<div class="ask"><h2>${title}</h2><p class="sub">${sub}</p></div><div class="two">${left}${right}</div>`, title.replace('<br>', ' '), 'pop'];
const T = {
    term: () => [agreeText(sheet.arg).slice(5), `<div class="scroll pad term"><p class="faint">체험판용 예시 약관이에요</p>${TERMS[sheet.arg].map(([t, s]) => `<h3>${t}</h3><p class="sub">${s}</p>`).join('')}</div>`],
    drop: () => pop(`${STORES[sheet.arg].name} 상품을<br>모두 삭제할까요?`, `담은 상품 ${S.cart.filter(c => c.store === sheet.arg).length}개가 장바구니에서 사라져요`, btn('close', '', '그대로 두기'), btn('dropall', sheet.arg, '삭제하기')),
    stock() { const it = item(sheet.arg); return pop('판매처의 재고가 변경되었어요', `${it.from} ${full(it)} (품절)<br>다른 판매처를 확인해주세요`, btn('close', '', '닫기'), btn('other', it.id, '다른 판매처 보기')); },
    price() { const it = item(sheet.arg), store = S.cart.find(c => c.item === it.id).store, now = goods(it, store); return pop('담은 상품의 가격이 바뀌었어요', `${it.from} ${full(it)}<br>${won(now - S.up[`${it.id}:${store}`])}원에서 ${won(now)}원으로 올랐어요`, btn('close', '', '닫기'), btn('other', it.id, '다른 판매처 보기')); },
    done: () => pop(`${STORES[sheet.arg].name}에서<br>장보기를 마쳤나요?`, '마쳤다고 하면 절약내역에 기록해요', btn('close', '', '아직이에요'), btn('bought', sheet.arg, '네, 마쳤어요')),
    place: () => pop('위치 약관에 동의해주세요', '가까운 매장을 찾을 때만<br>위치를 써요', btn('close', '', '닫기'), btn('placeok', '', '동의하기')),
    app: () => pop(`${STORES[sheet.arg].name} 앱을 먼저 설치해주세요`, '앱이 설치되어 있어야<br>장보러 이동할 수 있어요', btn('close', '', '닫기'), btn('install', '', '앱 스토어로 이동하기')),
    cam: () => pop('카메라 기능을 허용해주세요', '카메라를 켜야 식재료를 찍고<br>가격을 비교할 수 있어요', btn('leave', '', '닫기'), btn('allow', '', '설정으로 이동하기')),
    seller() {
        const it = item(top_().p.id), list = ranked(it);
        return ['판매처 선택하기', `<div class="scroll pad" role="radiogroup">${list.map((o, i) => { const on = o.store === sheet.store, out = gone(it.id, o.store), more = o.price - list[0].price; if (lost(it.id, o.store)) return `<div class="pick">${logo(o.store, 34)}<span class="grow"><b>${STORES[o.store].name}</b><small>가격을 확인하지 못했어요</small></span>${again(it.id, o.store)}</div>`; return btn('choose', o.store, `${on ? legend(i, out) : ''}${logo(o.store, 34)}<span class="grow"><b>${STORES[o.store].name}</b><small>${out ? '지금은 품절이에요' : fee(o.store) ? `배송비 ${won(fee(o.store))}원 포함` : i ? (i > 2 ? `최저가보다 +${won(more)}원 비싸요` : STORES[o.store].benefit ? '적립하기 좋아요!' : `최저가와 ${won(more)}원 차이예요`) : '종합적으로 가장 추천해요!'}</small></span><b>${won(o.price)}원</b><span class="tick"></span>`, `pick${i > 2 ? ' bad' : ''}`, `role="radio" aria-checked="${on}"${out ? ' disabled' : ''}`); }).join('')}</div>${btn('add', '', '이 판매처로 선택할게요', 'main', bad(it.id, sheet.store) ? 'disabled' : '')}`];
    },
    filter() {
        const f = S.filter, group = (k, title, opts) => `<h3>${title}</h3><div class="chips">${btn('opt', `${k}:`, '전체', 'opt', pressed(!f[k].length))}${opts.map(([v, t]) => btn('opt', `${k}:${v}`, t, 'opt', pressed(f[k].includes(v)))).join('')}</div>`, n = results(top_().p).length;
        return ['상세조건', `<div class="scroll pad" style="padding-bottom:24px">${group('store', '판매처', S.reg.map(s => [s, STORES[s].name]))}${group('ship', '배송', ['무료배송', '오늘도착', '새벽배송'].map(t => [t, t]))}${group('from', '상태', ['국내산', '수입산'].map(t => [t, t]))}</div><div class="act">${btn('clear', '', `${ic('undo', 18)}선택 초기화`, 'reset')}${btn('close', '', n ? `${n}개 상품 보기` : '다른 조건을 골라주세요', 'main')}</div>`];
    },
    share() {
        const it = item(top_().p.id), s = seller();
        const quad = (k, names) => `<div class="quad">${names.map((n, i) => btn('soon', '공유', `${img(`${k}${i + 1}.webp`, 70)}${n}`)).join('')}</div>`;
        return ['', `<div class="grip"></div><div class="shared"><span class="photo">${pic(it)}</span><span class="grow">[그래서 얼마야] ${full(it)}<br>${STORES[s].name} ${lost(it.id, s) ? '가격 확인 못함' : `${won(priceOf(it, s))}원`}</span>${xBtn()}</div>${quad('f', ['김예지 담임쌤', '재형동생', '어머니', '쿠팡 기사님'])}${quad('a', ['AirDrop', '메시지', 'Mail', '메모'])}${quad('b', ['복사', '즐겨찾기<br>추가', '읽어보기<br>추가', '북마크에<br>추가'])}`, '공유하기'];
    },
    buy() {
        const s = STORES[sheet.arg], rows = S.cart.filter(c => c.store === sheet.arg && !gone(c.item, c.store)), t = total(rows), to = josa(s.name, '으로', '로').replace(/몰으로$/, '몰로');
        return ['', `<div class="grip"></div><div class="ask">${logo(sheet.arg, 56)}<h2>${s.name}에서 장볼까요?</h2><p class="sub">상품 ${rows.length}개, 배송비 포함 ${won(t.pay)}원</p><p class="faint" style="margin-top:4px;font-size:14px">실제 앱에서는 ${to} 이동해요<br>체험판에서는 주문되지 않아요</p></div>${btn('buy', sheet.arg, sheet.going ? `${to} 이동하고 있어요` : '이동하기', 'main', sheet.going ? 'disabled' : '')}${btn('close', '', '조금 더 볼게요', 'text')}`, `${s.name}에서 장보기`];
    },
    found() {
        const one = (id, note) => { const it = item(id), o = ranked(it)[0]; return `<div class="offer alt on"><span class="legend">${img('m1.webp', 20)}<span class="green" style="font-size:14px">${note}</span></span><div style="display:contents"><span class="photo">${pic(it)}${logo(o.store, 30)}</span><span style="text-align:left"><small class="faint">${STORES[o.store].label}</small><h3>${it.from} ${full(it)}</h3><span class="price">${won(o.price)}<i>원</i></span><span class="tags"><span class="ok">AI 추천</span><span>${fee(o.store) ? '배송비 포함' : STORES[o.store].tags[0]}</span></span></span></div></div>`; };
        if (sheet.arg === 'yes') return ['', `<div class="grip"></div><div class="found"><h2><span class="green">지금 ${STORES[ranked(item('beef'))[0].store].name}</span>에서<br>더 저렴한 상품을 찾았어요</h2><p>가장 추천할 만한 상품으로 가져왔어요!</p></div><div class="offers alts">${one('beef', '오늘의 최저가!').replace('offer alt', 'offer alt wide')}</div>${btn('scanadd', 'beef', '장바구니 담기', 'main')}${btn('item', 'beef', '자세히 보기', 'text')}`, '스캔 결과'];
        return ['', `<div class="grip"></div><div class="found"><h2><span class="red">어디에서도</span><br>유사한 상품을 찾을 수 없었어요</h2><p>혹시 이런 상품은 어떠세요?</p></div><div class="offers alts drag" data-carousel>${ALTS.map((id, i) => one(id, i ? '이것도 좋아요' : '가장 추천해요!')).join('')}</div>${dots(3)}${btn('altgo', '', '지금 상품 바로가기', 'main')}${btn('close', '', '다시 찍기', 'text')}`, '스캔 결과'];
    },
};
const ALTS = ['pork', 'veg', 'onion'];

/* ---------- 그리기·이동 ---------- */
const tabOf = n => ({ on: 'on', login: 'on', consent: 'on', online: 'on', offline: 'on', welcome: 'on', scan: 'scan', cart: 'cart', recent: 'cart', my: 'my', saved: 'my', stores: 'my', addstore: S.pick ? 'on' : 'my', menu: 'home' })[n] || 'home';
/* 화면을 통째로 갈아 끼우지 않고 달라진 곳만 고친다. 그래야 색·회전·높이가 이전 상태에서 이어서 움직인다.
   data-k 같은 요소로 알아본다 / data-fold 접히며 나타나고 사라진다 / data-f 내용이 바뀌면 은은하게 바뀐다 / data-n 숫자가 이어서 센다 */
const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)', key = n => n.dataset?.k;
const fadeIn = el => calm || el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease' });
function morph(a, html) { const t = document.createElement('div'); t.innerHTML = html; kids(a, t); }
function kids(a, b) {
    const old = new Map([...a.children].filter(key).map(n => [key(n), n])), want = new Set([...b.children].map(key).filter(Boolean)), keep = new Set();
    let cur = a.firstChild;
    for (const n of [...b.childNodes]) {
        while (cur && key(cur) && !want.has(key(cur))) cur = cur.nextSibling;
        const k = key(n), m = k ? old.get(k) : cur && !key(cur) && cur.nodeName === n.nodeName ? cur : null;
        if (m) { if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur); patch(m, n); }
        else { a.insertBefore(n, cur); if (k) 'fold' in n.dataset ? fold(n, true) : fadeIn(n); }
        keep.add(m || n);
    }
    for (const c of [...a.childNodes]) if (!keep.has(c) && c.dataset?.moving !== 'out') c.dataset && 'fold' in c.dataset ? fold(c, false) : c.remove();
}
function patch(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    if (a.dataset.moving === 'out') fold(a, true);
    const n = a.dataset.n, isRadar = a.matches('.radar') && a.dataset.v !== b.dataset.v;
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !['data-moving', 'data-at'].includes(name)) a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    if (n && b.dataset.n) { if (n !== b.dataset.n) count(a, a._n ?? +n, +b.dataset.n); return; }
    if ('f' in b.dataset) { if (a.innerHTML !== b.innerHTML) { a.innerHTML = b.innerHTML; fadeIn(a); } return; }
    if (a.matches('.radar')) {
        if (isRadar) { bend(a, a._v || JSON.parse(a.dataset.v)); const w = $$('.w', b); $$('.w', a).forEach((t, i) => { if (t.textContent !== w[i].textContent) { t.textContent = w[i].textContent; fadeIn(t.parentNode); } }); }
        return;
    }
    kids(a, b);
}
function fold(el, open) {
    const now = el.dataset.moving ? el.offsetHeight : open ? 0 : el.offsetHeight;
    el._a?.cancel();
    if (calm) return open || el.remove();
    const full = el.offsetHeight, c = getComputedStyle(el), [pt, pb, mt, mb] = ['paddingTop', 'paddingBottom', 'marginTop', 'marginBottom'].map(p => parseFloat(c[p]));
    const at = r => ({ height: `${full * r}px`, minHeight: 0, paddingTop: `${pt * r}px`, paddingBottom: `${pb * r}px`, marginTop: `${mt * r}px`, marginBottom: `${mb * r}px`, opacity: r });
    el.dataset.moving = open ? 'in' : 'out'; el.inert = !open;
    el._a = el.animate([at(now / full), at(open ? 1 : 0)], { duration: 360, easing: EASE });
    el._a.onfinish = () => { if (open) delete el.dataset.moving; else el.remove(); };
}
function tween(el, step, ms = 420) {
    if (calm) return step(1);
    const id = el._t = {}, from = performance.now();
    (function tick(now) { if (el._t !== id) return; const p = Math.min(Math.max((now - from) / ms, 0), 1); step(1 - (1 - p) ** 3); if (p < 1) requestAnimationFrame(tick); })(from);
}
const count = (el, from, to) => tween(el, p => { el._n = p < 1 ? Math.round((from + (to - from) * p) / 10) * 10 : to; el.textContent = won(el._n); });
function bend(svg, from) { // 오각형이 이전 모양에서 새 모양으로 휜다
    const to = JSON.parse(svg.dataset.v), mix = (a, b, p) => a.map((v, i) => v + (b[i] - v) * p);
    tween(svg, p => {
        const v = svg._v = to.map((t, i) => t && mix(from[i] || t, t, p));
        $('.mine', svg).setAttribute('points', points(v[0])); $('.avg', svg).setAttribute('points', points(v[1] || []));
        $$('circle', svg).forEach((c, i) => { const [x, y] = pt(i, v[0][i]); c.setAttribute('cx', x); c.setAttribute('cy', y); });
    }, 480);
}
const zoom = () => stage.getBoundingClientRect().width / 402;
function centre() { // 고른 알약이 가려져 있으면 가운데로 데려온다
    const b = $('.sorts [aria-pressed="true"]', view), c = b.parentNode, k = zoom();
    c.scrollTo({ left: c.scrollLeft + (b.getBoundingClientRect().left - c.getBoundingClientRect().left) / k - (c.clientWidth - b.offsetWidth) / 2, behavior: smooth });
}
function leaveCopy() { // 떠나는 화면을 그대로 남겨 두고 그 위로 새 화면이 들어온다
    const g = view.cloneNode(true), from = $$('.scroll, .drag', view), to = $$('.scroll, .drag', g);
    g.removeAttribute('id'); $$('[id]', g).forEach(e => e.removeAttribute('id'));
    g.classList.add('ghost'); g.inert = true; stage.insertBefore(g, view);
    from.forEach((e, i) => { to[i].scrollTop = e.scrollTop; to[i].scrollLeft = e.scrollLeft; });
    return g;
}
function swap(kind, g) {
    const o = { duration: 420, easing: EASE, fill: 'backwards' }, still = { transform: 'none' }, right = { transform: 'translateX(100%)' }, left = { transform: 'translateX(-24%)' };
    g.style.zIndex = kind === 'back' ? 3 : 1;
    const a = kind === 'in' ? view.animate([right, still], o) : kind === 'back' ? view.animate([left, still], o) : view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease' });
    if (kind === 'in') g.animate([still, left], { ...o, fill: 'both' }); if (kind === 'back') g.animate([still, right], { ...o, fill: 'both' });
    a.onfinish = () => g.remove();
}
function draw(anim) {
    const t = top_(), html = V[t.name](t.p);
    if (anim) {
        $$('.ghost', stage).forEach(g => g.remove());
        const g = view.firstChild && !calm ? leaveCopy() : null;
        view.getAnimations().forEach(a => a.cancel());
        view.className = 'view'; view.innerHTML = html;
        const sc = $('.scroll', view), car = $('[data-carousel]', view), r = $('.radar', view);
        if (sc) sc.scrollTop = t.y || 0;
        if (car) car.scrollLeft = (t.p.at || 0) * step(car);
        if (g) swap(anim, g);
        if (r && anim === 'in') bend(r, [Array(5).fill(0), null]);
    } else {
        const was = new Map($$('.card', view).map(c => [key(c), c.getBoundingClientRect()])), k = zoom();
        view.classList.remove('busy'); morph(view, html);
        if (!calm && was.size) $$('.card', view).forEach(c => { // 정렬이 바뀌면 카드가 제자리를 찾아간다
            const a = was.get(key(c)), b = c.getBoundingClientRect(), x = a && (a.left - b.left) / k, y = a && (a.top - b.top) / k;
            if (x || y) c.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 420, easing: EASE });
        });
    }
    stage.classList.toggle('cam', t.name === 'scan');
    const car = $('[data-carousel]', view); if (car) watch(car);
    if (parent !== window) parent.postMessage({ app: 'at', at: tabOf(t.name) }, location.origin);
}
const online = () => navigator.onLine;
function halt() { // 화면을 떠나면 기다리던 일을 모두 멈춘다
    const t = top_(); clearTimeout(wait); S.check = null; S.retry = '';
    if (t?.load === 'wait') t.load = online() ? '' : 'net'; // 돌아왔을 때 회색 자리에 멈춰 있지 않게 한다
}
function load(anim = 'fade') { // 검색 결과와 최저가 비교는 회색 자리를 먼저 보여준다
    const t = top_(); clearTimeout(wait); t.load = 'wait'; draw(anim);
    wait = setTimeout(() => { t.load = online() ? '' : 'net'; draw('fade'); }, 600); // draw()는 카드 위치를 맞추지 않는다
}
function go(name, p = {}, anim = 'in') {
    halt(); closeSheet(false);
    const t = top_(); if (t) t.y = $('.scroll', view)?.scrollTop || 0;
    if (['home', 'scan', 'cart', 'on'].includes(name) && anim === 'fade') stack = [];
    if (name === 'on') { S.pick = []; S.agree = []; }
    stack.push({ name, p }); ['results', 'detail'].includes(name) ? load(anim) : draw(anim);
    if (name === 'scan' && !S.cam) openSheet('cam');
    const field = $('.searchbar input', view); if (field && matchMedia('(hover: hover)').matches) field.focus({ preventScroll: true });
}
function goBack() {
    halt();
    if (stack.length < 2) return go(S.pick ? 'on' : 'home', {}, 'fade');
    stack.pop(); draw('back'); resume();
}
const resume = () => { if (online() && top_().load === 'net') A.reload(); }; // 인터넷이 다시 연결되면 보던 화면을 이어서 불러온다
function openSheet(name, arg, store) { toastEl.classList.remove('show'); sheet = { name, arg, store, from: document.activeElement }; drawSheet(); $('[role$="dialog"]', pane).focus({ preventScroll: true }); }
function drawSheet(keep) {
    const [title, body, name, kind = 'sheet'] = T[sheet.name](), isPop = kind === 'pop';
    const html = `<div class="dim"${isPop ? '' : ' data-a="close"'}></div><div class="${kind}" role="${isPop ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-label="${name || title}" tabindex="-1">${title ? `<header><h2>${title}</h2>${xBtn()}</header>` : ''}${body}</div>`;
    if (keep) return morph(pane, html);
    pane = document.createElement('div'); pane.innerHTML = html; layer.append(pane); view.inert = true;
    const car = $('[data-carousel]', pane); if (car) watch(car);
}
function closeSheet(redraw = true) {
    if (!sheet) return;
    const { from } = sheet, p = pane;
    sheet = pane = null; view.inert = false; p.inert = true; p.className = 'out'; setTimeout(() => p.remove(), calm ? 0 : 280);
    if (redraw) { view.classList.contains('busy') ? draw() : from?.isConnected && from.focus({ preventScroll: true }); }
}
let toastTimer;
function toast(text, act = '', ms = 2600) { clearTimeout(toastTimer); toastEl.innerHTML = `<span>${text}</span>${act}`; toastEl.classList.add('show'); toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms); }
let undo; // 마지막 판매처 추가나 삭제를 되돌리는 함수
function canUndo(text, back) { undo = back; toast(text, btn('undo', '', '실행 취소'), 5000); }
const toCart = btn('tab', 'cart', '장바구니 보기');
function put(id, store) { // 같은 상품을 다시 담으면 판매처만 바뀐다
    const had = S.cart.find(c => c.item === id), same = had?.store === store;
    if (had) { had.store = store; had.ask = ''; had.up = 0; } else S.cart.push({ item: id, store });
    if (!S.open.includes(store)) S.open.push(store);
    toast(same ? '이미 장바구니에 담은 상품이에요' : had ? `판매처를 ${josa(STORES[store].name, '으로', '로').replace(/몰으로$/, '몰로')} 바꿨어요` : '장바구니에 담았어요', toCart, 5000);
}

/* 옆으로 넘기는 카드 */
const step = car => +car.dataset.step || 354;
function watch(car) {
    if (car._mark) return car._mark();
    const box = car.closest('#view, .sheet'), t = top_();
    const mark = car._mark = () => {
        const cards = [...car.children], at = car.scrollLeft + car.clientWidth >= car.scrollWidth - 2 ? cards.length - 1 : Math.round(car.scrollLeft / step(car));
        cards.forEach((c, i) => c.classList.toggle('on', i === at));
        $$('.dots button', box).forEach((d, i) => i === at ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current'));
        if (car.dataset.at === String(at)) return;
        car.dataset.at = at;
        if (box !== view || t !== top_()) return;
        t.p.at = at;
        if (t.name === 'on') morph($('.foot', view), onFoot(at)); else morph($('#compare'), compare(item(t.p.id), ranked(item(t.p.id)), at));
    };
    car.addEventListener('scroll', mark, { passive: true }); mark();
}
let dragged = false;
addEventListener('pointerdown', e => { // 마우스로도 끌어서 넘긴다(터치는 브라우저가 한다)
    dragged = false;
    const el = e.pointerType === 'mouse' && !e.button && e.target.closest('.drag'); if (!el) return;
    const x = e.clientX, left = el.scrollLeft, k = zoom(), end = new AbortController();
    addEventListener('pointermove', m => { if (Math.abs(m.clientX - x) > 5) { dragged = true; el.classList.add('held'); } if (dragged) el.scrollLeft = left - (m.clientX - x) / k; }, { signal: end.signal });
    addEventListener('pointerup', u => {
        end.abort(); if (!dragged || !el.matches('[data-carousel]')) return el.classList.remove('held');
        const move = (u.clientX - x) / k, to = Math.round(left / step(el)) + (move < -40 ? 1 : move > 40 ? -1 : 0);
        el.scrollTo({ left: to * step(el), behavior: smooth }); setTimeout(() => el.classList.remove('held'), 420);
    }, { signal: end.signal, once: true });
});

addEventListener('pointerdown', e => { // 시트는 위쪽 손잡이를 끌어내려 닫을 수 있다
    if (e.button || !pane || !e.target.closest('.grip, .sheet header') || e.target.closest('button')) return;
    const el = $('.sheet', pane), y = e.clientY, k = zoom(), end = new AbortController(); let d = 0;
    addEventListener('pointermove', m => { d = Math.max((m.clientY - y) / k, 0); el.style.transition = 'none'; el.style.transform = `translateY(${d}px)`; }, { signal: end.signal });
    const up = () => { end.abort(); el.style.transition = ''; if (d > 90) closeSheet(); else el.style.transform = ''; };
    ['pointerup', 'pointercancel'].forEach(n => addEventListener(n, up, { signal: end.signal }));
});

/* ---------- 동작 ---------- */
const toggle = (a, v) => a.includes(v) ? a.splice(a.indexOf(v), 1) : a.push(v);
const A = {
    go: v => { const [n, off] = v.split(':'); go(n, off ? { off: true } : {}); },
    tab: v => go(v, {}, 'fade'), back: goBack, leave: () => go('home', {}, 'fade'), logout() { S.away = S.by; go('on', {}, 'fade'); },
    join(v) {
        if (!online()) return toast('로그인하지 못했어요. 다시 시도해주세요');
        if (S.away === v) { Object.assign(S, { by: v, away: '', pick: null }); return go('home', {}, 'fade'); } // 쓰던 계정이면 기록을 그대로 두고 이어간다
        if (S.by !== v) S.agree = []; S.by = v; go('consent');
    },
    reload: () => top_().name === 'addstore' ? A.near() : load(),
    near() {
        if (!S.agree.includes(3)) return openSheet('place');
        const t = top_(), show = v => { t.load = v; morph($('#hints'), storeHints('', true)); };
        clearTimeout(wait); show('wait'); wait = setTimeout(() => show(online() ? 'done' : 'net'), 1200);
    },
    placeok() { S.agree.push(3); closeSheet(); A.near(); },
    retry(v) { // 못 가져온 판매처의 가격만 다시 가져온다
        const [id] = v.split(':'), t = top_(), show = () => { draw(); if (sheet) drawSheet(true); };
        clearTimeout(wait); S.retry = v; show();
        wait = setTimeout(() => {
            const store = ranked(item(id))[t.p.at]?.store, ok = online(); S.retry = '';
            if (ok) { S.miss = S.miss.filter(m => m !== v); if (store) $('[data-carousel]', view).scrollLeft = (t.p.at = ranked(item(id)).findIndex(o => o.store === store)) * 354; } // 순위가 바뀌어도 보던 카드에 머문다
            show(); if (!ok) toast(ASK.net);
        }, 1000);
    },
    soon: v => toast(v === '공유' ? '체험판에서는 공유되지 않아요' : `${josa(v, '은', '는')} 체험판에서 준비 중이에요`),
    find(v, el) { const q = v || el.dataset.q; S.asked = [q, ...S.asked.filter(x => x !== q)].slice(0, 6); reset(); go('results', { q }); },
    list(v) { reset(); S.sort = v === '오늘 최저가' ? '추천순' : '인기순'; go('results', { q: '', title: v, season: v === '제철 식재료' }); },
    forget() { S.asked = []; morph($('#hints'), hints('')); },
    sort: v => { S.sort = v; draw(); centre(); }, sheet(v) { const [n, arg] = v.split(':'); openSheet(n, arg, n === 'seller' ? seller() : ''); }, close: () => closeSheet(),
    opt(v) { const [k, x] = v.split(':'); if (x) toggle(S.filter[k], x); else S.filter[k] = []; drawSheet(true); draw(); },
    clear() { S.filter = { store: [], ship: [], from: [] }; if (sheet) drawSheet(true); draw(); },
    item(v) { // 판매처까지 넘어오면 그 판매처 카드부터 보여준다
        const [id, from] = v.split(':'), list = ranked(item(id)), at = Math.max(list.findIndex(o => o.store === from), 0);
        S.seen = [['오늘', id, list[at].store], ...S.seen.filter(r => r[1] !== id)]; go('detail', { id, from, at });
    },
    dot(v, el) { const car = $('[data-carousel]', el.closest('#view, .sheet')); car.scrollTo({ left: v * step(car), behavior: smooth }); },
    radar(v) { const t = top_(); if (t.name === 'radar') { t.p.store = v; draw(); centre(); } else go('radar', { id: t.p.id, store: v }); },
    choose(v) { sheet.store = v; drawSheet(true); },
    add() { const { store } = sheet; closeSheet(); put(top_().p.id, store); },
    open(v) { toggle(S.open, v); draw(); },
    remove(v) { S.cart = S.cart.filter(c => c.item !== v); draw(); toast('상품을 뺐어요'); },
    drop(v) { halt(); draw(); openSheet('drop', v); },
    dropall(v) { S.cart = S.cart.filter(c => c.store !== v); closeSheet(false); draw(); toast(`${STORES[v].name} 상품을 모두 삭제했어요`); },
    check(v) { // 체험판이라 누를 때마다 문제없음, 품절, 확인 못함, 가격 변경을 차례로 보여준다
        probe(v, '', () => {
            const left = S.cart.filter(c => c.store === v && !gone(c.item, v)), last = left.at(-1), ask = (rows, why) => { rows.forEach(c => { c.ask = why; }); if (!S.open.includes(v)) S.open.push(v); draw(); };
            if (!left.length) return draw();
            if (!online()) return ask(left, 'net');
            const turn = S.rest === v ? 0 : S.checks++ % 4; // 품절이나 가격 변경을 알린 바로 다음에는 그대로 장을 보게 한다
            S.rest = '';
            if (turn === 2) return ask([left[0]], 'stock');
            const out = turn === 1 && left.length > 1, up = turn === 3 && left.findLast(c => !S.up[`${c.item}:${v}`]);
            if (out) S.out.push(`${last.item}:${v}`);
            if (up) { S.up[`${up.item}:${v}`] = up.up = 400; if (!S.open.includes(v)) S.open.push(v); }
            if (out || up) S.rest = v;
            draw(); $(`[data-a="check"][data-v="${v}"]`, view)?.focus({ preventScroll: true });
            out ? openSheet('stock', last.item) : up ? openSheet('price', up.item) : openSheet('buy', v);
        });
    },
    recheck(v) { const c = S.cart.find(c => c.item === v); probe(c.store, v, () => { c.ask = online() ? '' : 'net'; draw(); }); },
    other: v => A.item(v),
    install() { S.app = true; closeSheet(); toast('체험판에서는 앱 스토어로 이동하지 않아요'); },
    allow() { S.cam = true; closeSheet(); },
    buy(v) {
        if (v === 'lotte' && !S.app) { closeSheet(false); return openSheet('app', v); } // 앱이 없는 판매처의 예
        const now = sheet; now.going = true; drawSheet(true); clearTimeout(wait);
        wait = setTimeout(() => { if (sheet !== now) return; closeSheet(false); openSheet('done', v); sheet.from = now.from; }, 1200); // 그사이 창을 닫았으면 묻지 않는다
    },
    bought(v) {
        const rows = S.cart.filter(c => c.store === v && !gone(c.item, v)), t = total(rows); S.done.unshift(['오늘', v, rows.length, t.pay, t.save]); S.cart = S.cart.filter(c => !rows.includes(c)); closeSheet(false); draw(); toast('절약내역에 기록했어요', btn('go', 'saved', '절약내역 보기'), 5000);
    },
    seen: v => { top_().p.tab = v; draw(); }, cat: v => { top_().p.cat = v; draw(); },
    reg(v) {
        (S.pick || S.reg).push(v); goBack();
        if (S.pick) return toast(`${josa(STORES[v].name, '을', '를')} 추가했어요`);
        const sc = $('.scroll', view); sc.scrollTop = sc.scrollHeight;
        canUndo(`${josa(STORES[v].label, '을', '를')} 추가했어요`, () => { S.reg = S.reg.filter(s => s !== v); S.filter.store = S.filter.store.filter(s => s !== v); });
    },
    unreg(v) { const a = S.pick || S.reg; if (!S.pick && a.length === 1) return toast('판매처를 한 곳 이상 남겨주세요');
        const at = a.indexOf(v), was = S.filter.store.includes(v), kept = S.filter.store = S.filter.store.filter(s => s !== v);
        toggle(a, v); draw();
        // 그사이 조건을 새로 시작했다면 상세조건은 되돌리지 않는다
        if (!S.pick) canUndo(`${josa(STORES[v].label, '을', '를')} 삭제했어요`, () => { if (!S.reg.includes(v)) S.reg.splice(at, 0, v); if (was && S.filter.store === kept) kept.push(v); });
    },
    undo() { undo?.(); undo = null; if (!view.classList.contains('busy')) draw(); },
    regdone() { toast(`판매처 ${S.reg.length}곳의 가격을 비교할게요`); goBack(); },
    slide: v => A.dot(v, $('.dots button', view)), tile: v => { toggle(S.pick, v); draw(); },
    agree(v) { if (v === 'all') S.agree = S.agree.length === 4 ? [] : [0, 1, 2, 3]; else toggle(S.agree, +v); draw(); },
    finish() { // 새로 가입했으니 이전 기록 없이 시작한다
        Object.assign(S, { reg: S.pick, pick: null, cart: [], open: [], out: [], done: [], seen: [], asked: [], checks: 0, rest: '', up: {}, miss: [MISS], away: '' }); undo = null; reset(); go('home', {}, 'fade');
    },
    shoot(v) { // 찾음, 비슷한 상품 추천, 흐린 사진을 차례로 보여준다. 값이 있으면 찍은 사진으로 다시 찾는다
        if (view.classList.contains('busy') && !v) return;
        view.classList.add('busy');
        const box = (icon, t, sub, cls, acts) => morph($('#finding'), `<div class="finding${acts ? ' stop' : ''}" data-k="box"><div data-f>${icon}</div><h2 data-f>${t}</h2><p data-f>${sub}</p>${acts ? `<div class="two">${acts}</div>` : `<div class="meter ${cls}"></div>`}</div>`), bang = '<i class="bang">!</i>';
        box(ic('search', 40), '<span class="green">유사한 상품</span>을<br>찾고 있는 중이에요', '잠시만 기다려주세요', '');
        const end = found => { $('.finding').classList.add('gone'); openSheet('found', found); };
        wait = setTimeout(() => {
            if (!online()) return box(bang, '인터넷 연결을 확인해주세요', '찍은 사진은 그대로 남아 있어요', '', btn('reshoot', '', '닫기') + btn('shoot', 'again', '다시 시도하기'));
            const turn = S.scans++ % 3;
            if (turn === 2) return box(bang, '상품이 잘 보이지 않아요', '밝은 곳에서 다시 찍어주세요', '', btn('reshoot', '', '다시 찍기'));
            if (turn || bad('beef', ranked(item('beef'))[0].store)) return end('no');
             box('<span class="tick on"></span>', '<span class="green">유사한 상품</span>을<br>지금 발견했어요', '지금 바로 보여드릴게요!', 'full'); wait = setTimeout(end, 700, 'yes');
        }, 1500);
    },
    reshoot() { $('.finding').classList.add('gone'); view.classList.remove('busy'); $('.shutter').focus({ preventScroll: true }); },
    scanadd(v) { put(v, ranked(item(v))[0].store); closeSheet(); }, altgo() { A.item(ALTS[$('[data-carousel]', pane).dataset.at || 0]); },
};
function probe(store, id, done) { halt(); S.check = { store, item: id }; draw(); wait = setTimeout(() => { S.check = null; done(); }, 1200); } // id가 없으면 그 판매처의 상품을 모두 확인한다
function reset() { S.filter = { store: [], ship: [], from: [] }; S.sort = '인기순'; }
addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || dragged) { dragged = false; return; }
    if (el.closest('#toast')) toastEl.classList.remove('show');
    A[el.dataset.a](el.dataset.v || '', el);
});
addEventListener('input', e => { const t = top_(); if (t.name === 'addstore') { clearTimeout(wait); t.load = ''; } morph($('#hints'), t.name === 'search' ? hints(e.target.value) : storeHints(e.target.value, t.p.off)); });
addEventListener('submit', e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q && top_().name === 'search') A.find(q); });
addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const no = pane && $('.pop button', pane);
    if (no) A[no.dataset.a](no.dataset.v, no); else if (sheet) closeSheet(); else if (parent !== window) parent.postMessage({ app: 'close' }, location.origin);
});
addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data?.go) return;
    const v = e.data.go; if (v !== 'on') S.pick = null; S.away = '';
    if (v === 'search') return go('search', {}, 'fade');
    go(v, {}, 'fade');
});

function fit() { // 가로로 눕힌 휴대폰에서는 높이에 맞춰 줄이고 가운데에 둔다
    // 휴대폰 틀 안에서는 상태 표시줄을 그리고, 실제 휴대폰에서 가득 채울 때는 뺀다
    document.documentElement.classList.toggle('bare', parent.matchMedia('(max-width: 720px), (max-height: 500px)').matches);
    const k = Math.min(innerWidth / 402, innerHeight / 530);
    stage.style.cssText = `left:${(innerWidth - 402 * k) / 2}px;height:${innerHeight / k}px;transform:scale(${k})`;
}
addEventListener('online', resume);
addEventListener('resize', fit); fit();
go('home', {}, 'fade');
/* 다음 화면의 그림을 미리 받아 두어 하나씩 늦게 뜨지 않게 한다 */
addEventListener('load', () => [...ITEMS.map(i => i.img), ...ORDER.map(s => `s-${s}`), 'm1', 'm2', 'm3', 'coupon', 'coin', 'on1', 'on2', 'on3', 'done', 'scan', 'l-kakao', 'l-naver', 'l-google', ...'fab'.split('').flatMap(c => [1, 2, 3, 4].map(i => c + i))].map(n => `${n}.webp`).concat(['truck', 'share', 'chev', 'close', 'undo', 'robot', 'home', 'bag-on', 'camera', 'pin'].map(n => `${n}.svg`)).forEach(src => { new Image().src = src; }));
