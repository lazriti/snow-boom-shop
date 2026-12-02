const tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
if (tg) {
    tg.expand();
    if (tg.initDataUnsafe && tg.initDataUnsafe.user) {
        const user = tg.initDataUnsafe.user;
        const nameInput = document.getElementById('user-name');
        const contactInput = document.getElementById('user-contact');
        if (nameInput && user.first_name) nameInput.value = user.first_name;
        if (contactInput && user.username) contactInput.value = '@' + user.username;
    }
}

// Синхронизация наличия и цены из ссылки бота (?d=1:10:500,2:10:450,...)
function applyCatalogFromUrl() {
    if (typeof PRODUCTS === 'undefined' || !Array.isArray(PRODUCTS)) return;
    const params = new URLSearchParams(window.location.search);

    const dataParam = params.get('d');
    if (dataParam) {
        dataParam.split(',').forEach(entry => {
            const [id, qty, price] = entry.split(':');
            const product = PRODUCTS.find(p => String(p.id) === id);
            if (product) {
                if (!isNaN(parseInt(qty))) product.stock = parseInt(qty);
                if (!isNaN(parseInt(price))) product.price = parseInt(price);
            }
        });
        return;
    }

    // На случай старого формата ссылки (?s=1:10,2:5)
    const stockParam = params.get('s');
    if (stockParam) {
        stockParam.split(',').forEach(pair => {
            const [id, qty] = pair.split(':');
            const product = PRODUCTS.find(p => String(p.id) === id);
            if (product && !isNaN(parseInt(qty))) {
                product.stock = parseInt(qty);
            }
        });
    }
}
applyCatalogFromUrl();

let cart = {};
let sortState = {
    field: null,
    dir: { price: 'desc', stock: 'desc' }
};

// Контроль ввода @username (только английские буквы, цифры и _)
const contactInput = document.getElementById('user-contact');
if (contactInput) {
    contactInput.addEventListener('input', () => {
        let val = contactInput.value.replace(/[^a-zA-Z0-9_@]/g, '');
        val = val.replace(/@/g, '');
        if (val.length > 0) {
            val = '@' + val;
        }
        contactInput.value = val;
    });
}

// Фильтр
function toggleFilter(event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('filter-menu');
    if (menu) menu.classList.toggle('hidden');
}

document.addEventListener('click', (e) => {
    const menu = document.getElementById('filter-menu');
    const btn = document.getElementById('filter-btn');
    if (menu && btn && !menu.contains(e.target) && !btn.contains(e.target)) {
        menu.classList.add('hidden');
    }
});

function toggleSort(field) {
    if (sortState.field === field) {
        sortState.dir[field] = (sortState.dir[field] === 'desc') ? 'asc' : 'desc';
    } else {
        sortState.field = field;
    }
    updateFilterUI();
    renderProducts(true);
}

function updateFilterUI() {
    const btnPrice = document.getElementById('sort-price');
    const btnStock = document.getElementById('sort-stock');
    const arrowPrice = document.getElementById('arrow-price');
    const arrowStock = document.getElementById('arrow-stock');
    const subPrice = document.getElementById('sub-price');
    const subStock = document.getElementById('sub-stock');
    const mainBtn = document.getElementById('filter-btn');

    if (btnPrice) btnPrice.classList.toggle('selected', sortState.field === 'price');
    if (btnStock) btnStock.classList.toggle('selected', sortState.field === 'stock');
    if (mainBtn) mainBtn.classList.toggle('active', sortState.field !== null);

    if (arrowPrice) arrowPrice.classList.toggle('flipped', sortState.dir.price === 'asc');
    if (subPrice) subPrice.innerText = sortState.dir.price === 'desc' ? 'выше' : 'ниже';

    if (arrowStock) arrowStock.classList.toggle('flipped', sortState.dir.stock === 'asc');
    if (subStock) subStock.innerText = sortState.dir.stock === 'desc' ? 'больше' : 'меньше';
}

// Отрисовка товаров + карусель фоток + плавный перелёт карточек
function renderProducts(animate = false) {
    const grid = document.getElementById('products-grid');
    const countEl = document.getElementById('items-count');
    if (!grid) return;

    if (typeof PRODUCTS === 'undefined' || !Array.isArray(PRODUCTS)) {
        grid.innerHTML = '<p style="grid-column: 1/-1; text-align:center; color:#e11d48; font-weight:700; padding:20px;">Ошибка: проверь файл products.js (возможно, опечатка в коде или файл не сохранён)</p>';
        return;
    }

    const oldPositions = {};
    if (animate) {
        grid.querySelectorAll('.product-card').forEach(card => {
            oldPositions[card.dataset.id] = card.getBoundingClientRect();
        });
    }

    if (countEl) countEl.innerText = `${PRODUCTS.length} шт.`;

    let list = [...PRODUCTS];
    if (sortState.field === 'price') {
        list.sort((a, b) => sortState.dir.price === 'desc' ? b.price - a.price : a.price - b.price);
    } else if (sortState.field === 'stock') {
        list.sort((a, b) => sortState.dir.stock === 'desc' ? b.stock - a.stock : a.stock - b.stock);
    }

    grid.innerHTML = '';

    list.forEach(product => {
        const inStock = product.stock > 0;
        const qtyInCart = cart[product.id] || 0;

        const imgs = (product.images && product.images.length > 0)
            ? product.images
            : [product.image || 'img/mascot.jpg'];
        const hasSlider = imgs.length > 1;

        let actionHtml = '';
        if (!inStock) {
            actionHtml = `<button class="add-btn" disabled>Нет</button>`;
        } else if (qtyInCart > 0) {
            actionHtml = `
                <div class="card-counter">
                    <button onclick="changeQty(${product.id}, -1)">-</button>
                    <span>${qtyInCart}</span>
                    <button onclick="changeQty(${product.id}, 1)" ${qtyInCart >= product.stock ? 'disabled' : ''}>+</button>
                </div>
            `;
        } else {
            actionHtml = `<button class="add-btn" onclick="changeQty(${product.id}, 1)">В корзину</button>`;
        }

        const videoBtnHtml = product.video
            ? `<button class="video-badge" onclick="openVideo(${product.id}, event)">▶ Видео</button>`
            : '';

        const imagesHtml = imgs
            .map(src => `<img src="${src}" alt="${product.name}" class="product-img" loading="lazy">`)
            .join('');

        const sliderControlsHtml = hasSlider ? `
            <button class="slider-nav prev" onclick="slidePhoto(${product.id}, -1, event)">‹</button>
            <button class="slider-nav next" onclick="slidePhoto(${product.id}, 1, event)">›</button>
            <div class="slider-dots" id="dots-${product.id}">
                ${imgs.map((_, i) => `<button class="slider-dot ${i === 0 ? 'active' : ''}" onclick="goToPhoto(${product.id}, ${i}, event)"></button>`).join('')}
            </div>
        ` : '';

        const card = document.createElement('div');
        card.className = `product-card ${!inStock ? 'out-of-stock' : ''}`;
        card.dataset.id = product.id;
        card.innerHTML = `
            <div>
                <div class="product-img-wrap ${hasSlider ? 'has-slider' : ''}">
                    <div class="slider-track" id="slider-${product.id}" onscroll="onSliderScroll(${product.id})">
                        ${imagesHtml}
                    </div>
                    ${sliderControlsHtml}
                    ${videoBtnHtml}
                </div>
                <div class="product-title">${product.name}</div>
                <div class="product-desc">${product.desc}</div>
                <div class="product-stock ${!inStock ? 'empty' : ''}">
                    ${inStock ? `Осталось: ${product.stock} шт.` : 'Нет в наличии'}
                </div>
            </div>
            <div class="product-footer">
                <span class="product-price">${product.price} ₽</span>
                ${actionHtml}
            </div>
        `;
        grid.appendChild(card);
    });

    if (animate) {
        grid.querySelectorAll('.product-card').forEach(card => {
            const oldPos = oldPositions[card.dataset.id];
            if (!oldPos) return;
            const newPos = card.getBoundingClientRect();
            const dx = oldPos.left - newPos.left;
            const dy = oldPos.top - newPos.top;

            if (dx !== 0 || dy !== 0) {
                card.style.transition = 'none';
                card.style.transform = `translate(${dx}px, ${dy}px)`;
                card.offsetHeight;
                card.style.transition = 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)';
                card.style.transform = 'translate(0, 0)';
            }
        });
    }
}

// Управление каруселью фоток
function slidePhoto(id, delta, event) {
    if (event) event.stopPropagation();
    const track = document.getElementById(`slider-${id}`);
    if (!track) return;
    const width = track.clientWidth;
    const total = track.children.length;
    let index = Math.round(track.scrollLeft / width) + delta;
    if (index < 0) index = total - 1;
    if (index >= total) index = 0;
    track.scrollTo({ left: index * width, behavior: 'smooth' });
}

function goToPhoto(id, index, event) {
    if (event) event.stopPropagation();
    const track = document.getElementById(`slider-${id}`);
    if (!track) return;
    track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
}

function onSliderScroll(id) {
    const track = document.getElementById(`slider-${id}`);
    const dotsWrap = document.getElementById(`dots-${id}`);
    if (!track || !dotsWrap) return;
    const index = Math.round(track.scrollLeft / track.clientWidth);
    Array.from(dotsWrap.children).forEach((dot, i) => {
        dot.classList.toggle('active', i === index);
    });
}

// Встроенный видеоплеер
function openVideo(id, event) {
    if (event) event.stopPropagation();
    const product = PRODUCTS.find(p => p.id == id);
    if (!product || !product.video) return;

    const modal = document.getElementById('video-modal');
    const video = document.getElementById('player-video');
    document.getElementById('video-title').innerText = product.name;

    video.src = product.video;
    modal.classList.remove('hidden');
    video.play().catch(() => {});
}

function closeVideo() {
    const modal = document.getElementById('video-modal');
    const video = document.getElementById('player-video');
    video.pause();
    video.removeAttribute('src');
    video.load();
    modal.classList.add('hidden');
}

// Корзина
function changeQty(id, delta) {
    const product = PRODUCTS.find(p => p.id == id);
    if (!product) return;

    const next = (cart[id] || 0) + delta;
    if (next <= 0) {
        delete cart[id];
    } else if (next <= product.stock) {
        cart[id] = next;
    }

    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');

    updateCartBar();
    renderProducts(false);
    const cartModal = document.getElementById('cart-modal');
    if (cartModal && !cartModal.classList.contains('hidden')) {
        renderCartItems();
    }
}

function updateCartBar() {
    const bar = document.getElementById('cart-bar');
    let totalCount = 0;
    let totalPrice = 0;

    for (const [id, qty] of Object.entries(cart)) {
        const product = PRODUCTS.find(p => p.id == id);
        if (product) {
            totalCount += qty;
            totalPrice += product.price * qty;
        }
    }

    if (totalCount > 0) {
        bar.classList.remove('hidden');
        document.getElementById('cart-count').innerText = totalCount;
        document.getElementById('cart-total-price').innerText = totalPrice;
        document.getElementById('modal-total').innerText = totalPrice;
    } else {
        bar.classList.add('hidden');
        closeCart();
    }
}

function openCart() {
    renderCartItems();
    document.getElementById('cart-modal').classList.remove('hidden');
}

function closeCart() {
    document.getElementById('cart-modal').classList.add('hidden');
}

function renderCartItems() {
    const container = document.getElementById('cart-items');
    container.innerHTML = '';

    for (const [id, qty] of Object.entries(cart)) {
        const product = PRODUCTS.find(p => p.id == id);
        if (!product) continue;

        const item = document.createElement('div');
        item.className = 'cart-item';
        item.innerHTML = `
            <div>
                <div style="font-weight:700; font-size:14px;">${product.name}</div>
                <div style="color:var(--blue-main); font-weight:700; font-size:13px;">${product.price * qty} ₽</div>
            </div>
            <div class="qty-controls">
                <button class="qty-btn" onclick="changeQty(${id}, -1)">-</button>
                <span>${qty}</span>
                <button class="qty-btn" onclick="changeQty(${id}, 1)" ${qty >= product.stock ? 'disabled' : ''}>+</button>
            </div>
        `;
        container.appendChild(item);
    }
}

// История заказов
function getHistory() {
    try {
        return JSON.parse(localStorage.getItem('snow_boom_history') || '[]');
    } catch {
        return [];
    }
}

function saveToHistory(order) {
    const history = getHistory();
    history.unshift({
        date: new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
        items: order.items,
        total: order.total
    });
    localStorage.setItem('snow_boom_history', JSON.stringify(history.slice(0, 20)));
}

function openHistory() {
    closeCart();
    const list = document.getElementById('history-list');
    const history = getHistory();

    if (history.length === 0) {
        list.innerHTML = '<div class="history-empty">Вы ещё ничего не заказывали</div>';
    } else {
        list.innerHTML = history.map((ord, idx) => `
            <div class="history-card">
                <div class="history-card-top">
                    <span>Заказ #${history.length - idx}</span>
                    <span>${ord.date}</span>
                </div>
                <div class="history-items">
                    ${ord.items.map(i => `• ${i.name} × ${i.qty} шт. (${i.price} ₽)`).join('<br>')}
                </div>
                <div class="history-total">Итого: ${ord.total} ₽</div>
            </div>
        `).join('');
    }
    document.getElementById('history-modal').classList.remove('hidden');
}

function closeHistory() {
    document.getElementById('history-modal').classList.add('hidden');
}

// Отправка заказа
function submitOrder() {
    const name = document.getElementById('user-name').value.trim();
    const username = document.getElementById('user-contact').value.trim();
    const comment = document.getElementById('user-comment').value.trim();

    if (!name) {
        alert("Укажите ваше имя!");
        return;
    }

    if (!/^@[a-zA-Z0-9_]{3,32}$/.test(username)) {
        alert("Укажите корректный @username на английском языке (например, @ivan_2027)!");
        return;
    }

    const itemsList = [];
    let total = 0;
    for (const [id, qty] of Object.entries(cart)) {
        const product = PRODUCTS.find(p => p.id == id);
        itemsList.push({
            id: product.id,
            name: product.name,
            qty: qty,
            price: product.price * qty
        });
        total += product.price * qty;
    }

    const orderData = { name, username, comment, items: itemsList, total };
    saveToHistory(orderData);

    if (tg) {
        try {
            tg.sendData(JSON.stringify(orderData));
        } catch (e) {
            alert("Откройте магазин через кнопку «Открыть магазин SNOW BOOM» после команды /start");
        }
    } else {
        alert("Откройте магазин внутри Telegram через кнопку после команды /start");
    }
}
// Падающий снег
const canvas = document.getElementById('snow-canvas');
if (canvas) {
    const ctx = canvas.getContext('2d');
    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    const snowflakes = Array.from({ length: 45 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 3 + 1.5,
        d: Math.random() * 1.2 + 0.5
    }));

    function drawSnow() {
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "rgba(147, 197, 253, 0.7)";
        ctx.beginPath();
        snowflakes.forEach(f => {
            ctx.moveTo(f.x, f.y);
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2, true);
        });
        ctx.fill();
        snowflakes.forEach(f => {
            f.y += f.d;
            if (f.y > height) {
                f.y = -5;
                f.x = Math.random() * width;
            }
        });
        requestAnimationFrame(drawSnow);
    }

    window.addEventListener('resize', () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    });

    drawSnow();
}

renderProducts(false);
