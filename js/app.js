import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, collection, addDoc, query, orderBy,
  limit, onSnapshot, serverTimestamp, deleteDoc, updateDoc, Timestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const loginView = $("login-view");
const appView = $("app-view");
const userArea = $("user-area");
const loginMessage = $("login-message");
const postMessage = $("post-message");

let auth;
let db;
let currentUser = null;
let unsubscribePosts = null;
let unsubscribeEvents = null;
let calendarEvents = [];
let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = dateKey(new Date());
let editingEventId = null;

const configReady = firebaseConfig.apiKey !== "ここにAPI_KEY"
  && firebaseConfig.projectId !== "ここにPROJECT_ID";

if (!configReady) {
  loginMessage.textContent = "初期設定がまだだよ。READMEの手順に沿ってFirebaseの設定を入れてね。";
  $("login-button").disabled = true;
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  $("login-button").addEventListener("click", login);
  $("logout-button").addEventListener("click", logout);
  $("post-form").addEventListener("submit", createPost);
  $("event-form").addEventListener("submit", saveEvent);
  $("calendar-prev").addEventListener("click", () => changeCalendarMonth(-1));
  $("calendar-next").addEventListener("click", () => changeCalendarMonth(1));
  $("calendar-today").addEventListener("click", () => {
    calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    selectedCalendarDate = dateKey(new Date());
    renderCalendar();
  });
  $("event-cancel").addEventListener("click", resetEventForm);
  $("event-delete").addEventListener("click", deleteCurrentEvent);
  document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => showPanel(button.dataset.panel));
  });
  document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => showPanel(button.dataset.goto));
  });

  onAuthStateChanged(auth, async user => {
    if (!user) {
      currentUser = null;
      showLogin();
      if (unsubscribePosts) unsubscribePosts();
      if (unsubscribeEvents) unsubscribeEvents();
      return;
    }
    try {
      // ログインできただけでは入室させず、管理者が登録したメンバー情報を確認する。
      const memberSnap = await getDoc(doc(db, "members", user.uid));
      if (!memberSnap.exists() || memberSnap.data().active !== true) {
        await signOut(auth);
        loginMessage.textContent = "このGoogleアカウントはメンバー登録されていないか、現在利用停止中だよ。管理者に連絡してね。";
        return;
      }
      currentUser = { ...user, member: memberSnap.data() };
      showApp();
      startPostFeed();
      startCalendarFeed();
    } catch (error) {
      console.error(error);
      await signOut(auth);
      loginMessage.textContent = "メンバー確認に失敗したよ。Firebaseの設定と通信環境を確認してね。";
    }
  });
}


async function login() {
  loginMessage.textContent = "";

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({
      prompt: "select_account"
    });

    await signInWithPopup(auth, provider);

  } catch (error) {
    console.error("Googleログインエラー:", error);
    console.error("エラーコード:", error.code);
    console.error("エラーメッセージ:", error.message);

    loginMessage.textContent =
      "ログイン失敗: " +
      (error.code || error.message || "原因不明");

  }
}


async function logout() {
  if (!confirm("ログアウトする？")) return;
  await signOut(auth);
}

function showLogin() {
  loginView.classList.remove("hidden");
  appView.classList.add("hidden");
  userArea.classList.add("hidden");
}

function showApp() {
  loginView.classList.add("hidden");
  appView.classList.remove("hidden");
  userArea.classList.remove("hidden");
  $("user-name").textContent = currentUser.member.displayName || currentUser.displayName || "メンバー";
  renderCalendar();
  resetEventForm();
  showPanel("home-panel");
}

function showPanel(panelId) {
  document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.toggle("hidden", panel.id !== panelId));
  document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.panel === panelId));
}

async function createPost(event) {
  event.preventDefault();
  if (!currentUser) return;
  const title = $("post-title").value.trim();
  const body = $("post-body").value.trim();
  if (!title || !body) return;
  const submit = $("post-form").querySelector('button[type="submit"]');
  submit.disabled = true;
  postMessage.textContent = "投稿中…";
  try {
    await addDoc(collection(db, "posts"), {
      title,
      body,
      authorUid: currentUser.uid,
      authorName: currentUser.member.displayName || currentUser.displayName || "メンバー",
      createdAt: serverTimestamp()
    });
    $("post-form").reset();
    postMessage.textContent = "投稿したよ！";
  } catch (error) {
    console.error(error);
    postMessage.textContent = "投稿できなかったよ。Firestoreのルールを確認してね。";
  } finally {
    submit.disabled = false;
  }
}

function startPostFeed() {
  if (unsubscribePosts) unsubscribePosts();
  const postsQuery = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(50));
  unsubscribePosts = onSnapshot(postsQuery, snapshot => {
    const posts = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderPosts($("all-posts"), posts);
    renderPosts($("recent-posts"), posts.slice(0, 3));
  }, error => {
    console.error(error);
    $("all-posts").innerHTML = '<p class="muted">投稿を読み込めなかったよ。Firestoreのルールを確認してね。</p>';
    $("recent-posts").innerHTML = '<p class="muted">投稿を読み込めなかったよ。</p>';
  });
}

function renderPosts(container, posts) {
  if (!posts.length) {
    container.innerHTML = '<p class="muted">まだ投稿はないよ。最初の投稿をしてみよう！</p>';
    return;
  }
  container.replaceChildren();
  for (const post of posts) {
    const article = document.createElement("article");
    article.className = "post-item";
    const date = post.createdAt?.toDate ? post.createdAt.toDate().toLocaleString("ja-JP") : "投稿直後";
    const meta = document.createElement("div");
    meta.className = "post-meta";
    meta.textContent = `${post.authorName || "メンバー"} ・ ${date}`;
    const heading = document.createElement("h3");
    heading.textContent = post.title || "（タイトルなし）";
    const body = document.createElement("p");
    body.textContent = post.body || "";
    article.append(meta, heading, body);

    if (currentUser && (post.authorUid === currentUser.uid || currentUser.member.role === "admin")) {
      const actions = document.createElement("div");
      actions.className = "post-actions";
      const del = document.createElement("button");
      del.className = "small-action delete";
      del.textContent = "削除";
      del.addEventListener("click", async () => {
        if (!confirm("この投稿を削除する？")) return;
        try { await deleteDoc(doc(db, "posts", post.id)); }
        catch (error) { console.error(error); alert("削除できなかったよ。"); }
      });
      actions.append(del);
      article.append(actions);
    }
    container.append(article);
  }
}


// ------------------------------
// 部会メンバー限定カレンダー
// ------------------------------
function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dateTimeLocalValue(date) {
  const pad = value => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function startCalendarFeed() {
  if (unsubscribeEvents) unsubscribeEvents();
  $("calendar-status").innerHTML = "<i></i> LOADING";
  unsubscribeEvents = onSnapshot(collection(db, "events"), snapshot => {
    calendarEvents = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    calendarEvents.sort((a, b) => (a.startAt?.toMillis?.() || 0) - (b.startAt?.toMillis?.() || 0));
    $("calendar-status").innerHTML = "<i></i> LIVE";
    renderCalendar();
  }, error => {
    console.error("カレンダー取得エラー:", error);
    $("calendar-status").textContent = "ERROR";
    $("calendar-event-list").innerHTML = '<p class="muted">予定を読み込めなかったよ。Firestoreのルールを確認してね。</p>';
  });
}

function changeCalendarMonth(amount) {
  calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + amount, 1);
  selectedCalendarDate = dateKey(calendarCursor);
  resetEventForm();
  renderCalendar();
}

function renderCalendar() {
  const year = calendarCursor.getFullYear();
  const month = calendarCursor.getMonth();
  $("calendar-month-label").textContent = `${year}年 ${month + 1}月`;
  $("selected-date-label").textContent = new Date(`${selectedCalendarDate}T00:00:00`).toLocaleDateString("ja-JP", {
    year: "numeric", month: "long", day: "numeric", weekday: "long"
  });

  const grid = $("calendar-grid");
  grid.replaceChildren();
  ["日", "月", "火", "水", "木", "金", "土"].forEach(label => {
    const heading = document.createElement("div");
    heading.className = "calendar-weekday";
    heading.textContent = label;
    grid.append(heading);
  });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((firstDay + daysInMonth) / 7) * 7;
  const todayKey = dateKey(new Date());

  for (let i = 0; i < cellCount; i++) {
    const day = i - firstDay + 1;
    const cellDate = new Date(year, month, day);
    const key = dateKey(cellDate);
    const inMonth = day >= 1 && day <= daysInMonth;
    const dayEvents = inMonth ? calendarEvents.filter(event => event.startAt?.toDate && dateKey(event.startAt.toDate()) === key) : [];

    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day";
    if (!inMonth) button.classList.add("outside-month");
    if (key === selectedCalendarDate) button.classList.add("selected");
    if (key === todayKey) button.classList.add("today");
    button.disabled = !inMonth;

    const number = document.createElement("span");
    number.className = "calendar-day-number";
    number.textContent = inMonth ? String(day) : "";
    button.append(number);

    if (dayEvents.length) {
      const count = document.createElement("span");
      count.className = "calendar-event-count";
      count.textContent = `${dayEvents.length}件`;
      button.append(count);
    }
    button.addEventListener("click", () => {
      selectedCalendarDate = key;
      resetEventForm();
      renderCalendar();
    });
    grid.append(button);
  }

  renderSelectedDateEvents();
}

function renderSelectedDateEvents() {
  const container = $("calendar-event-list");
  const dayEvents = calendarEvents.filter(event =>
    event.startAt?.toDate && dateKey(event.startAt.toDate()) === selectedCalendarDate
  );
  container.replaceChildren();

  if (!dayEvents.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "この日の予定はまだないよ。右側のフォームから追加できるよ。";
    container.append(empty);
    return;
  }

  for (const event of dayEvents) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "calendar-event-item";
    const time = document.createElement("span");
    time.className = "calendar-event-time";
    time.textContent = event.startAt?.toDate
      ? event.startAt.toDate().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })
      : "時刻未設定";
    const content = document.createElement("span");
    content.className = "calendar-event-content";
    const title = document.createElement("strong");
    title.textContent = event.title || "（タイトルなし）";
    const detail = document.createElement("small");
    detail.textContent = event.description || event.authorName || "";
    content.append(title, detail);
    item.append(time, content);
    item.addEventListener("click", () => loadEventIntoForm(event));
    container.append(item);
  }
}

function loadEventIntoForm(event) {
  editingEventId = event.id;
  $("event-form-heading").textContent = "予定を編集";
  $("event-title").value = event.title || "";
  $("event-start").value = event.startAt?.toDate ? dateTimeLocalValue(event.startAt.toDate()) : "";
  $("event-end").value = event.endAt?.toDate ? dateTimeLocalValue(event.endAt.toDate()) : "";
  $("event-description").value = event.description || "";
  $("event-submit").textContent = "変更を保存";
  $("event-cancel").classList.remove("hidden");
  $("event-delete").classList.toggle("hidden", !(event.createdBy === currentUser.uid || currentUser.member.role === "admin"));
  $("event-message").textContent = event.createdBy === currentUser.uid || currentUser.member.role === "admin"
    ? "この予定を編集できるよ。"
    : "この予定は閲覧できるけど、編集できるのは登録者または管理者だよ。";
  $("event-submit").disabled = !(event.createdBy === currentUser.uid || currentUser.member.role === "admin");
}

function resetEventForm() {
  editingEventId = null;
  $("event-form").reset();
  $("event-form-heading").textContent = "予定を追加";
  $("event-submit").textContent = "予定を登録";
  $("event-submit").disabled = false;
  $("event-cancel").classList.add("hidden");
  $("event-delete").classList.add("hidden");
  $("event-message").textContent = "";
  const day = new Date(`${selectedCalendarDate}T12:00:00`);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10, 0);
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11, 0);
  $("event-start").value = dateTimeLocalValue(start);
  $("event-end").value = dateTimeLocalValue(end);
}

async function saveEvent(event) {
  event.preventDefault();
  if (!currentUser) return;

  const title = $("event-title").value.trim();
  const description = $("event-description").value.trim();
  const startDate = new Date($("event-start").value);
  const endDate = new Date($("event-end").value);

  if (!title || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    $("event-message").textContent = "予定名と日時を入力してね。";
    return;
  }
  if (endDate <= startDate) {
    $("event-message").textContent = "終了日時は開始日時より後にしてね。";
    return;
  }

  const submit = $("event-submit");
  submit.disabled = true;
  $("event-message").textContent = "保存中…";

  const eventData = {
    title,
    description,
    startAt: Timestamp.fromDate(startDate),
    endAt: Timestamp.fromDate(endDate),
    updatedAt: serverTimestamp()
  };

  try {
    const wasEditing = Boolean(editingEventId);
    if (wasEditing) {
      await updateDoc(doc(db, "events", editingEventId), eventData);
    } else {
      await addDoc(collection(db, "events"), {
        ...eventData,
        createdBy: currentUser.uid,
        authorName: currentUser.member.displayName || currentUser.displayName || "メンバー",
        createdAt: serverTimestamp()
      });
    }
    resetEventForm();
    $("event-message").textContent = wasEditing ? "予定を更新したよ！" : "予定を登録したよ！";
  } catch (error) {
    console.error("予定保存エラー:", error);
    $("event-message").textContent = `保存できなかったよ: ${error.code || error.message}`;
  } finally {
    submit.disabled = false;
  }
}

async function deleteCurrentEvent() {
  if (!editingEventId) return;
  if (!confirm("この予定を削除する？")) return;
  try {
    await deleteDoc(doc(db, "events", editingEventId));
    resetEventForm();
    $("event-message").textContent = "予定を削除したよ。";
  } catch (error) {
    console.error("予定削除エラー:", error);
    $("event-message").textContent = `削除できなかったよ: ${error.code || error.message}`;
  }
}
