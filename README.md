# やまぐち総文2028 写真部門 生徒部門別部会ポータル

GitHub Pages + Firebase Authentication + Cloud Firestore で動かす、メンバー限定ポータルの初期版です。

## 重要：公開範囲について

GitHub Pagesで配信するHTML/CSS/JavaScriptは公開されます。ログイン画面を付けても、サイトのソース自体は非公開になりません。
このプロジェクトでは、メンバーの投稿データをFirestoreに置き、Firestore Security Rulesで承認済みメンバーだけに読み書きを許可します。個人情報・秘密情報をHTMLやJavaScriptに書かないでください。

## 1. Firebaseプロジェクトを作る

1. https://console.firebase.google.com/ を開く。
2. 新しいプロジェクトを作成する。
3. Authentication → Sign-in method → Google を有効にする。
4. Authentication → Settings → Authorized domains に、公開後のGitHub Pagesホスト名を追加する。例：`ユーザー名.github.io`
5. プロジェクト設定 → 全般 → マイアプリ → Webアプリを追加する。
6. 表示されたFirebase設定値を `js/firebase-config.js` に転記する。
7. Firestore Databaseを作成する。

## 2. Firestoreルールを設定

Firebase Console → Firestore Database → Rules に `firestore.rules` の内容を貼り付けて公開する。

## 3. 最初の管理者を登録する

1. いったんGitHub Pagesでサイトを公開する。
2. 管理者にするGoogleアカウントでログインする。最初はメンバー未登録なので、入室拒否されるのが正常。
3. Firebase Console → Authentication → Users で、そのアカウントのUIDをコピーする。
4. Firestore → Data で `members` コレクションを作成し、ドキュメントIDをそのUIDにする。
5. 次のフィールドを追加する。

| フィールド | 型 | 値 |
|---|---|---|
| active | boolean | true |
| role | string | admin |
| displayName | string | 管理者の表示名 |
| email | string | 管理者のGoogleアカウント |

6. サイトを再読み込みしてログインする。

## 4. メンバーを追加する

各メンバーに一度ログインしてもらい、Authentication → UsersでUIDを確認します。
Firestoreの `members` にUIDをドキュメントIDとして登録し、以下を設定します。

- `active`: boolean `true`
- `role`: string `member`
- `displayName`: string（画面に表示する名前）
- `email`: string（Googleアカウント）

利用停止にするときは `active` を `false` にします。
※この初期版では、メンバー登録はFirebase Consoleから行います。管理者用メンバー管理画面は次の開発段階で追加できます。

## 5. Googleカレンダーを設定する

1. 部会用Googleカレンダーを用意する。
2. カレンダーの設定 → 特定のユーザーまたはグループと共有 から、各メンバーのGoogleアカウントに閲覧権限を付ける。
3. カレンダーの統合 → カスタマイズ／埋め込みコードからiframeのURLを取得する。
4. URLを `js/firebase-config.js` の `calendarEmbedUrl` に設定する。

非公開カレンダーなので、URLを知っているだけでは予定を見られません。閲覧するGoogleアカウントに共有権限が必要です。カレンダーの公開設定は有効にしないでください。

## 6. GitHub Pagesで公開する

1. GitHubで新しいリポジトリを作成する。
2. このフォルダ内のファイルをリポジトリ直下にアップロードする。
3. Settings → Pages → Deploy from a branch を選ぶ。
4. Branchを `main`、Folderを `/ (root)` にしてSave。
5. 表示されたURLを開いて確認する。

## 7. ローカルで確認するとき

ES ModulesとFirebase Authenticationを使うため、`file://` で `index.html` を直接開かないでください。
VS CodeのLive Serverなど、localhostで配信して確認してください。localhostをFirebase AuthenticationのAuthorized domainsにも追加します。

## 現在の初期版に含まれる機能

- Googleログイン
- Firestore上のメンバー登録確認
- メンバー限定の投稿一覧（リアルタイム更新）
- 全メンバーの投稿
- 自分の投稿の削除、管理者による全投稿削除
- 非公開Googleカレンダーの埋め込み枠
- ダークモードのレスポンシブ画面

## 次の開発候補

- 投稿編集機能
- 管理者用メンバー管理画面
- 投稿カテゴリ（お知らせ・予定・活動報告）
- 投稿への返信
- カレンダー予定の追加フォーム（Google Calendar API連携）
- 新着投稿通知
