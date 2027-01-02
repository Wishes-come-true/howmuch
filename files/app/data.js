/* 체험판의 모든 가격은 예시다. 화면의 순위·절약액·합계는 전부 이 표에서 계산한다. */
/* 점수(0~1)는 자세히보기의 오각형에 쓴다: ship 배송비, speed 배송 속도, point 적립, vol 용량 */
const STORES = {
    coupang: { name: '쿠팡', label: '쿠팡 로켓배송', at: '온라인 쇼핑몰', tags: ['무료배송', '오늘도착'], shipText: '로켓배송으로 배송비는 <b>무료</b>예요', benefit: '', ship: 1, speed: 1, point: 0.2, vol: 0.7 },
    emart: { name: '이마트', label: '이마트 범계역점', at: '경기 안양시 동안구 관양동', far: '350m', offline: true, tags: ['오늘도착', '포인트적립'], shipText: '매장에서 받으면 <b>무료</b>예요', benefit: '<b>포인트</b>를 적립할 수 있어요', ship: 0.6, speed: 0.8, point: 0.95, vol: 0.9 },
    gmarket: { name: 'G마켓', label: 'G마켓 슈퍼딜', at: '온라인 쇼핑몰', tags: ['무료배송', '쿠폰적립'], shipText: '슈퍼딜 상품은 배송비가 <b>무료</b>예요', benefit: '<b>쿠폰</b>을 받을 수 있어요', ship: 1, speed: 0.5, point: 0.8, vol: 0.6 },
    lotte: { name: '롯데마트', label: '롯데마트 제타', at: '온라인 쇼핑몰', tags: ['무료배송', '쿠폰적립'], shipText: '첫 주문 배송비는 <b>무료</b>예요', benefit: '<b>쿠폰</b>을 받을 수 있어요', ship: 0.9, speed: 0.6, point: 0.7, vol: 0.8 },
    homeplus: { name: '홈플러스', label: '홈플러스 평촌점', at: '경기 안양시 동안구 비산동', far: '1.2km', offline: true, tags: ['오늘도착', '포인트적립'], shipText: '매장에서 받으면 <b>무료</b>예요', benefit: '<b>포인트</b>를 적립할 수 있어요', ship: 0.6, speed: 0.8, point: 0.8, vol: 0.7 },
    ssg: { name: 'SSG몰', label: 'SSG몰 쓱배송', at: '온라인 쇼핑몰', tags: ['새벽배송', '포인트적립'], shipText: '배송비 <b>3,000원</b>이 들어요', benefit: '<b>포인트</b>를 적립할 수 있어요', ship: 0.3, speed: 0.9, point: 0.9, vol: 0.7 },
    kurly: { name: '마켓컬리', label: '마켓컬리 샛별배송', at: '온라인 쇼핑몰', tags: ['새벽배송'], shipText: '배송비 <b>3,000원</b>이 들어요', benefit: '', ship: 0.3, speed: 0.95, point: 0.4, vol: 0.6 },
    oasis: { name: '오아시스', label: '오아시스 새벽배송', at: '온라인 쇼핑몰', tags: ['무료배송', '새벽배송'], shipText: '새벽배송 배송비는 <b>무료</b>예요', benefit: '', ship: 1, speed: 0.9, point: 0.3, vol: 0.6 },
    bmart: { name: '배민 B마트', label: '배민 B마트', at: '배달의민족', tags: ['오늘도착'], shipText: '배달비 <b>3,000원</b>이 들어요', benefit: '', ship: 0.3, speed: 1, point: 0.3, vol: 0.5 },
};
/* price 순서: 쿠팡, 이마트, G마켓, 롯데마트, 홈플러스, SSG몰, 마켓컬리, 오아시스, B마트 */
const ORDER = Object.keys(STORES);
const ITEMS = [
    { id: 'carrot', name: '제주 흙당근', unit: '3개', from: '국내산', cat: '채소', img: 'p-carrot', cover: 1, season: 1, pop: 98, sold: 71, price: [2580, 2980, 3100, 3050, 3200, 3150, 3400, 2790, 3300] },
    { id: 'apple', name: '안동 사과', unit: '1개', from: '국내산', cat: '과일', img: 'p-apple', season: 1, pop: 97, sold: 92, words: '제철', price: [4100, 4300, 4500, 4600, 4800, 4700, 4900, 4400, 4350] },
    { id: 'carrotbag', name: '손질 당근', unit: '1봉', from: '국내산', cat: '채소', img: 'p-carrotbag', cover: 1, pop: 90, sold: 64, price: [13400, 12200, 12900, 13100, 12800, 13600, 14200, 11900, 14500] },
    { id: 'applebag', name: '안동 사과', unit: '1봉', from: '국내산', cat: '과일', img: 'p-applebag', cover: 1, season: 1, pop: 89, sold: 80, words: '제철', price: [13500, 12200, 12900, 13200, 12800, 13400, 14100, 12600, 14400] },
    { id: 'beef', name: '우삼겹', unit: '500g', from: '수입산', cat: '정육', img: 'p-beef', cover: 1, pop: 88, sold: 85, words: '소고기 구이', price: [11900, 13200, 13500, 12900, 13800, 13900, 14500, 12700, 14900] },
    { id: 'pork', name: '돼지고기 목살', unit: '500g', from: '국내산', cat: '정육', img: 'p-pork', pop: 93, sold: 96, words: '구이', price: [15180, 13900, 14900, 14500, 14200, 15800, 16500, 14800, 16200] },
    { id: 'tomato', name: '완숙 토마토', unit: '1kg', from: '국내산', cat: '과일', img: 'p-tomato', season: 1, pop: 86, sold: 77, words: '채소', price: [7200, 5980, 6700, 6900, 6300, 7100, 7800, 6500, 7500] },
    { id: 'onion', name: '흙대파', unit: '1단', from: '국내산', cat: '채소', img: 'p-onion', pop: 91, sold: 95, words: '파', price: [2990, 2780, 3300, 2480, 2880, 3400, 3600, 2900, 3500] },
    { id: 'eggplant', name: '가지', unit: '3개', from: '국내산', cat: '채소', img: 'p-eggplant', season: 1, pop: 74, sold: 52, price: [3100, 3300, 2700, 3200, 2980, 3500, 3700, 3050, 3600] },
    { id: 'mini', name: '미니 당근', unit: '300g', from: '수입산', cat: '채소', img: 'p-bowl', cover: 1, pop: 72, sold: 49, price: [3900, 4200, 3700, 4100, 3850, 4400, 4600, 4000, 4500] },
    { id: 'washed', name: '세척 당근', unit: '2개', from: '수입산', cat: '채소', img: 'p-carrot3', cover: 1, pop: 69, sold: 58, price: [1980, 2100, 2250, 1890, 2050, 2300, 2500, 2150, 2400] },
    { id: 'veg', name: '모둠 채소', unit: '1박스', from: '국내산', cat: '채소', img: 'p-veg', pop: 66, sold: 41, words: '파프리카 브로콜리 당근 토마토 대파', price: [14900, 15800, 15200, 13800, 14500, 16200, 17500, 14200, 16800] },
];
const CATEGORIES = {
    과일: ['사과', '토마토', '배', '감귤/한라봉', '딸기', '바나나', '포도', '복숭아', '수박', '참외', '블루베리', '아보카도'],
    채소: ['당근', '대파', '가지', '파프리카', '브로콜리', '양파', '감자', '상추', '버섯'],
    정육: ['돼지고기', '우삼겹', '닭고기', '오리고기', '양념육'],
    '수산/해산물': ['고등어', '연어', '오징어', '새우', '조개'],
    '우유/유제품': ['우유', '요거트', '치즈', '버터'],
    '냉동/간편식': ['만두', '피자', '밀키트', '볶음밥'],
    '쌀/잡곡/견과': ['백미', '현미', '콩', '아몬드'],
    '면/양념/오일': ['라면', '파스타', '고추장', '참기름'],
    '빵/디저트': ['식빵', '케이크', '쿠키'],
    '음료/커피/차': ['생수', '주스', '커피', '녹차'],
    건강식품: ['홍삼', '비타민', '유산균'],
};
