// Firebase Consoleで取得したWebアプリの設定
export const firebaseConfig = {
  apiKey: "AIzaSyAdCGeHOwx6wcNsoL7BfxtZPeCX9aA3Hlw",
  authDomain: "yamaguchi-scf28-photo.firebaseapp.com",
  projectId: "yamaguchi-scf28-photo",
  storageBucket: "yamaguchi-scf28-photo.firebasestorage.app",
  messagingSenderId: "820078508855",
  appId: "1:820078508855:web:d5f5025ee0c734f676b8b2",
  measurementId: "G-9E7DPBS9W6"
};

// 埋め込み候補のカレンダー一覧
// adminOnly: true にすると管理者（role === "admin"）のみ選択可能
export const calendarOptions = [
  {
    id: "committee",
    label: "生徒部門別部会専用",
    url: "https://calendar.google.com/calendar/embed?src=710ee790bb422ea17c70cec2d7770a34793c7aa022d5683e8a328a91beb33a13%40group.calendar.google.com&ctz=Asia%2FTokyo",
    adminOnly: false
  },
  {
    id: "general",
    label: "全体 連絡等 やまぐち総文2028 写真部門",
    url: "https://calendar.google.com/calendar/embed?src=classroom105371168983488451341%40group.calendar.google.com&ctz=Asia%2FTokyo",
    adminOnly: false
  }
];