# SigV4

Emela 0.29.2 の JS ターゲットで AWS Signature Version 4 の署名ヘッダーを生成します。
他の Pome には依存しません。
[外部関数](src/crypto.mjs) は Node.js の `node:crypto` による MD5、SHA-256、HMAC-SHA256 の計算に限定しています。

## 使い方

このリポジトリの `examples/consumer/` と同じ階層の Pome からローカルで利用する場合は、次の設定を追加します。

```toml
[dependencies]
"github.com/kanaru0928/aws-emela-runtime/sigv4" = "v0.2.0"

[replace]
"github.com/kanaru0928/aws-emela-runtime/sigv4" = { path = "../../sigv4" }

[external]
allow = ["github.com/kanaru0928/aws-emela-runtime/sigv4"]
```

```emela
import SigV4.{Scope}
import Std.Bytes
import Std.Instant.{Instant}

fn signed_list(access: String, secret: String, token: Option[String], now: Instant) {
  keys = SigV4.credentials(access, secret, token)
  base = "https://example-bucket.s3.us-east-1.amazonaws.com"
  scope = Scope(base:, region: "us-east-1", service: "s3")
  SigV4.sign(keys, scope, now, "GET", "#{base}/?list-type=2", [], Bytes.empty())
}
```

`credentials` は不正なキーやトークンを `InvalidCredentials` として拒否します。
`sign` は署名範囲と送信内容を検査し、失敗時は `SigningFailure` を返します。
`sign_unsigned` は `sign` と同じ引数を取り、正規リクエストと `x-amz-content-sha256` ヘッダーに `UNSIGNED-PAYLOAD` を使います。
`Content-MD5` が必須の操作では署名前に `checksum_headers(headers, body)` を呼び、返されたヘッダーを署名に渡します。
成功時は返されたヘッダー全体と、署名時と同じメソッド、URL、本文を使って送信してください。
署名済みヘッダーはログに出力しないでください。

認証情報の取得、期限の確認、接続先の解決は呼び出し側で行います。
これらをまとめて利用する場合は [AwsRuntime](../README.md) を参照してください。

## 検証

このディレクトリで `emela check` と `emela test` を実行します。
