// ─── Firebase Realtime Database 기반 게시판 ───
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import {
    getDatabase,
    ref,
    push,
    onValue,
    set,
    get,
    runTransaction,
    serverTimestamp,
    query,
    orderByChild,
    limitToLast
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

// ─── Firebase Config (실제 키) ───────────────────────────────────
const firebaseConfig = {
    apiKey: "AIzaSyBsGNN_uXn9cAR2owDbq8-8kh7ELVLESLY",
    authDomain: "yehyun-d50fb.firebaseapp.com",
    databaseURL: "https://yehyun-d50fb-default-rtdb.firebaseio.com",
    projectId: "yehyun-d50fb",
    storageBucket: "yehyun-d50fb.firebasestorage.app",
    messagingSenderId: "753732892099",
    appId: "1:753732892099:web:2908b5495a43febdc83976",
    measurementId: "G-DKEX2HN9YS"
};

const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);

// ─── 모달 UI 생성 ───────────────────────────────────────────────
function createBoardModal() {
    const modal = document.createElement('div');
    modal.id = 'board-modal';
    modal.className = 'board-modal hidden';
    modal.innerHTML = `
        <div class="board-modal-overlay" id="board-modal-overlay"></div>
        <div class="board-modal-panel">
            <div class="board-modal-header">
                <div class="board-modal-title">
                    <i class="ph-fill ph-chat-circle-dots"></i>
                    <h2>🔥 실시간 음악 추천 게시판</h2>
                    <span class="board-live-badge">LIVE</span>
                </div>
                <button class="board-modal-close" id="board-modal-close" aria-label="게시판 닫기">
                    <i class="ph ph-x"></i>
                </button>
            </div>

            <div class="board-write-section">
                <div class="board-user-info">
                    <div class="board-avatar" id="board-avatar-preview">🎵</div>
                    <div class="board-user-name" id="board-username-display">게스트</div>
                </div>
                <div class="board-write-form">
                    <div class="form-row">
                        <div class="form-field">
                            <label><i class="ph ph-music-note"></i> 추천 곡</label>
                            <input type="text" id="board-music-title" placeholder="곡 제목 + 아티스트 (예: APT. - ROSÉ)" maxlength="80" />
                        </div>
                        <div class="form-field">
                            <label><i class="ph ph-tag"></i> 태그</label>
                            <select id="board-tag">
                                <option value="신나는">🔥 신나는</option>
                                <option value="감성">🌙 감성</option>
                                <option value="힐링">🌿 힐링</option>
                                <option value="운동">💪 운동</option>
                                <option value="드라이브">🚗 드라이브</option>
                                <option value="새벽">✨ 새벽감성</option>
                                <option value="파티">🎉 파티</option>
                                <option value="기타">🎵 기타</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-field full-width">
                        <label><i class="ph ph-pencil-simple"></i> 추천 이유</label>
                        <textarea id="board-content" placeholder="이 곡을 추천하는 이유, 어울리는 상황을 자유롭게 써주세요! 😊" maxlength="200" rows="3"></textarea>
                        <div class="char-count"><span id="board-char-count">0</span>/200</div>
                    </div>
                    <button class="btn-board-submit" id="btn-submit-board">
                        <i class="ph-fill ph-paper-plane-right"></i> 게시하기
                    </button>
                </div>
            </div>

            <div class="board-list-section">
                <div class="board-list-header">
                    <span class="board-count-label">전체 <strong id="board-total-count">0</strong>개의 추천</span>
                    <div class="board-sort-tabs">
                        <button class="sort-tab active" data-sort="latest">최신순</button>
                        <button class="sort-tab" data-sort="popular">인기순</button>
                    </div>
                </div>
                <div class="board-list" id="board-list">
                    <div class="board-loading">
                        <div class="loading-spinner"></div>
                        <p>게시글을 불러오는 중...</p>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// ─── 유틸 ────────────────────────────────────────────────────────
const avatarEmojis = ['🎵','🎶','🎸','🎹','🥁','🎺','🎷','🎻','🎤','🎧'];
function getAvatar(name) {
    if (!name) return '🎵';
    return avatarEmojis[name.charCodeAt(0) % avatarEmojis.length];
}

function timeAgo(ts) {
    if (!ts) return '';
    const diff = Math.floor((Date.now() - ts) / 1000);
    if (diff < 60)   return '방금 전';
    if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
    if (diff < 86400)return `${Math.floor(diff / 3600)}시간 전`;
    return `${Math.floor(diff / 86400)}일 전`;
}

const tagColors = {
    '신나는':'#FF6B6B','감성':'#A29BFE','힐링':'#55EFC4',
    '운동':'#FD79A8','드라이브':'#FDCB6E','새벽':'#74B9FF',
    '파티':'#FF7675','기타':'#6C5CE7'
};

function escapeHTML(str) {
    return String(str)
        .replace(/&/g,'&amp;').replace(/</g,'&lt;')
        .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─── 게시글 카드 렌더링 ─────────────────────────────────────────
function renderBoardItem(key, data) {
    const color   = tagColors[data.tag] || '#6C5CE7';
    const avatar  = getAvatar(data.author);
    const likedKey= `board_liked_${key}`;
    const isLiked = localStorage.getItem(likedKey) === '1';
    const likes   = data.likes || 0;

    const item = document.createElement('div');
    item.className = 'board-item';
    item.dataset.id = key;
    item.innerHTML = `
        <div class="board-item-top">
            <div class="board-item-user">
                <span class="board-item-avatar">${avatar}</span>
                <div>
                    <span class="board-item-author">${escapeHTML(data.author || '익명')}</span>
                    <span class="board-item-time">${timeAgo(data.createdAt)}</span>
                </div>
            </div>
            <span class="board-item-tag" style="background:${color}20;color:${color};border-color:${color}40;">${data.tag || '기타'}</span>
        </div>
        <div class="board-item-music">
            <i class="ph-fill ph-music-note"></i>
            <strong>${escapeHTML(data.musicTitle || '')}</strong>
        </div>
        <p class="board-item-content">${escapeHTML(data.content || '')}</p>
        <div class="board-item-actions">
            <button class="btn-board-like ${isLiked ? 'liked' : ''}" data-id="${key}">
                <i class="${isLiked ? 'ph-fill' : 'ph'} ph-heart"></i>
                <span class="like-count">${likes}</span>
            </button>
        </div>
    `;
    return item;
}

// ─── 데이터 & 렌더링 ────────────────────────────────────────────
let allPosts   = {};   // { key: data }
let currentSort= 'latest';
let unsubscribe= null;

function loadBoard() {
    const listEl = document.getElementById('board-list');
    if (!listEl) return;

    listEl.innerHTML = `<div class="board-loading"><div class="loading-spinner"></div><p>불러오는 중...</p></div>`;

    const postsRef = ref(db, 'board_posts');

    if (unsubscribe) unsubscribe();

    // onValue : 실시간 변경 감지
    unsubscribe = onValue(postsRef, (snapshot) => {
        allPosts = {};
        if (snapshot.exists()) {
            snapshot.forEach(child => {
                allPosts[child.key] = child.val();
            });
        }
        renderList();

        const countEl = document.getElementById('board-total-count');
        if (countEl) countEl.textContent = Object.keys(allPosts).length;
    }, (error) => {
        console.error('게시판 오류:', error);
        const listEl = document.getElementById('board-list');
        if (listEl) listEl.innerHTML = `
            <div class="board-error">
                <i class="ph ph-warning-circle"></i>
                <p>데이터베이스 연결 실패</p>
                <small>Realtime Database 규칙을 확인해주세요</small>
            </div>`;
    });
}

function renderList() {
    const listEl = document.getElementById('board-list');
    if (!listEl) return;

    let entries = Object.entries(allPosts); // [[key, data], ...]

    if (!entries.length) {
        listEl.innerHTML = `
            <div class="board-empty">
                <i class="ph ph-music-notes-simple"></i>
                <p>아직 추천 글이 없어요!</p>
                <small>첫 번째 음악을 추천해보세요 🎵</small>
            </div>`;
        return;
    }

    // 정렬
    if (currentSort === 'latest') {
        entries.sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
    } else {
        entries.sort((a, b) => (b[1].likes || 0) - (a[1].likes || 0));
    }

    listEl.innerHTML = '';
    entries.forEach(([key, data]) => {
        listEl.appendChild(renderBoardItem(key, data));
    });

    // 좋아요 이벤트 바인딩
    listEl.querySelectorAll('.btn-board-like').forEach(btn => {
        btn.addEventListener('click', handleLike);
    });
}

// ─── 좋아요 ─────────────────────────────────────────────────────
async function handleLike(e) {
    const btn      = e.currentTarget;
    const key      = btn.dataset.id;
    const likedKey = `board_liked_${key}`;
    const isLiked  = localStorage.getItem(likedKey) === '1';
    const countEl  = btn.querySelector('.like-count');
    const icon     = btn.querySelector('i');

    // 낙관적 UI
    if (isLiked) {
        localStorage.removeItem(likedKey);
        btn.classList.remove('liked');
        icon.className = 'ph ph-heart';
        countEl.textContent = Math.max(0, parseInt(countEl.textContent) - 1);
    } else {
        localStorage.setItem(likedKey, '1');
        btn.classList.add('liked');
        icon.className = 'ph-fill ph-heart';
        countEl.textContent = parseInt(countEl.textContent) + 1;
        btn.classList.add('like-burst');
        setTimeout(() => btn.classList.remove('like-burst'), 400);
    }

    // Realtime DB — 트랜잭션으로 안전하게 증감
    const likeRef = ref(db, `board_posts/${key}/likes`);
    try {
        await runTransaction(likeRef, (current) => {
            return (current || 0) + (isLiked ? -1 : 1);
        });
    } catch (err) {
        console.error('좋아요 오류:', err);
    }
}

// ─── 글 작성 ─────────────────────────────────────────────────────
async function submitPost() {
    const musicTitle = document.getElementById('board-music-title')?.value.trim();
    const content    = document.getElementById('board-content')?.value.trim();
    const tag        = document.getElementById('board-tag')?.value;
    const submitBtn  = document.getElementById('btn-submit-board');

    if (!musicTitle) {
        showBoardToast('곡 제목을 입력해주세요! 🎵', 'warn');
        document.getElementById('board-music-title')?.focus();
        return;
    }
    if (!content) {
        showBoardToast('추천 이유를 입력해주세요! ✍️', 'warn');
        document.getElementById('board-content')?.focus();
        return;
    }

    const currentUser = window.__vibeCurrentUser || { name: '익명', studentId: 'guest' };

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="ph ph-circle-notch" style="animation:spin 1s linear infinite;display:inline-block"></i> 게시 중...';

    try {
        const postsRef = ref(db, 'board_posts');
        await push(postsRef, {
            musicTitle,
            content,
            tag,
            author:    currentUser.name,
            studentId: currentUser.studentId,
            likes:     0,
            createdAt: Date.now()   // Realtime DB는 Date.now() 사용
        });

        document.getElementById('board-music-title').value = '';
        document.getElementById('board-content').value     = '';
        document.getElementById('board-char-count').textContent = '0';
        showBoardToast('추천 글이 등록됐어요! 🎉', 'success');
    } catch (err) {
        console.error('게시 오류:', err);
        showBoardToast('오류가 발생했어요. 다시 시도해주세요.', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="ph-fill ph-paper-plane-right"></i> 게시하기';
    }
}

// ─── 토스트 ──────────────────────────────────────────────────────
function showBoardToast(msg, type = 'success') {
    let toast = document.getElementById('board-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'board-toast';
        document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.className   = `board-toast show ${type}`;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 3000);
}

// ─── 모달 열기 / 닫기 ───────────────────────────────────────────
function openBoard() {
    const modal = document.getElementById('board-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    loadBoard();

    const cu = window.__vibeCurrentUser || { name: '익명' };
    const nameEl   = document.getElementById('board-username-display');
    const avatarEl = document.getElementById('board-avatar-preview');
    if (nameEl)   nameEl.textContent   = cu.name;
    if (avatarEl) avatarEl.textContent = getAvatar(cu.name);
}

function closeBoard() {
    const modal = document.getElementById('board-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    if (unsubscribe) { unsubscribe(); unsubscribe = null; }
}

// ─── DOM Ready ───────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
    createBoardModal();

    document.getElementById('btn-open-board')?.addEventListener('click', openBoard);

    document.addEventListener('click', (e) => {
        if (e.target.closest('#board-modal-close')) closeBoard();
        if (e.target.id === 'board-modal-overlay')  closeBoard();
        if (e.target.closest('#btn-submit-board'))  submitPost();

        const tab = e.target.closest('.sort-tab');
        if (tab) {
            document.querySelectorAll('.sort-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentSort = tab.dataset.sort;
            renderList();
        }
    });

    document.addEventListener('input', (e) => {
        if (e.target.id === 'board-content') {
            const len = e.target.value.length;
            const el  = document.getElementById('board-char-count');
            if (el) {
                el.textContent = len;
                el.style.color = len > 180 ? '#FF6B6B' : '';
            }
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeBoard();
    });
});
