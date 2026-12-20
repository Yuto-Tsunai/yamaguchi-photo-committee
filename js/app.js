import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, collection, addDoc, query, orderBy,
  limit, onSnapshot, serverTimestamp, deleteDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig, calendarOptions } from "./firebase-config.js";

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
let isLoggingIn = false;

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
    } catch (error) {
      console.error(error);
      await signOut(auth);
      loginMessage.textContent = "メンバー確認に失敗したよ。Firebaseの設定と通信環境を確認してね。";
    }
  });
}

async function login() {
  if (isLoggingIn) return;
  isLoggingIn = true;
  $("login-button").disabled = true;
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
  } finally {
    isLoggingIn = false;
    $("login-button").disabled = false;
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
  setupCalendarSelector();
  showPanel("home-panel");
}

function getAvailableCalendars() {
  const role = currentUser?.member?.role || "member";
  const allowed = currentUser?.member?.allowedCalendars;
  const list = Array.isArray(calendarOptions) ? calendarOptions : [];

  return list.filter(item => {
    if (Array.isArray(allowed) && !allowed.includes(item.id)) {
      return false;
    }
    if (item.adminOnly && role !== "admin") {
      return false;
    }
    return true;
  });
}

function setupCalendarSelector() {
  const select = $("calendar-select");
  const frame = $("google-calendar-frame");
  if (!frame) return;

  const available = getAvailableCalendars();
  console.log("登録カレンダー:", calendarOptions);
console.log("表示可能カレンダー:", available);
console.log("選択欄:", select);

  if (select) {
    select.replaceChildren();
    available.forEach(item => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.label;
      select.append(option);
    });
    select.disabled = available.length <= 1;

    const applySelectedCalendar = () => {
      const chosen = available.find(item => item.id === select.value) || available[0];
      frame.src = chosen ? chosen.url : "";
    };

    select.onchange = applySelectedCalendar;
    applySelectedCalendar();
  } else if (available[0]) {
    frame.src = available[0].url;
  }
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