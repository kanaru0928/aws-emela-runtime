# aws-emela-runtime

[smithy-emela](https://github.com/kanaru0928/smithy-emela) 向けの AWS ランタイムです。
Emela 0.29.2 の JS ターゲットと Node.js 26.13.1 で検証しています。
認証情報の取得と期限管理、接続先の解決は `AwsRuntime` が担当します。
署名は同じリポジトリの [SigV4 Pome](sigv4/README.md) に委譲します。
署名だけが必要な場合は Smithy に依存せずに `SigV4` を利用できます。

## 使い方

[利用例の Pome.toml](examples/consumer/Pome.toml) にローカル参照と外部関数の許可設定があります。
`[replace]` は未公開のパッケージをこの作業ツリーから読み込むための設定です。
メタデータ通信には `http-client-emela` の `Client.Node.SystemHttp` を使うため、利用側では `sigv4` と `http-client-emela` の外部関数を許可します。
公開タグを使う場合は、ルートの Pome に `sigv4/` のファイルも含まれるため、`aws-emela-runtime` も許可します。
`emela pome add --allow-external github.com/kanaru0928/aws-emela-runtime` を実行すると、必要な許可をまとめて追加できます。
依存先の `[replace]` は引き継がれないので、ローカル開発時には利用側でも `aws-emela-runtime` と `aws-emela-runtime/sigv4` のパスを指定してください。

```emela
import AwsRuntime.{Credentials}
import SmithyEmelaRuntime.Auth
import Std.Bytes
import Std.Instant.{Instant}

fn configure() {
  Auth.resolve(AwsRuntime.default_provider())
}

fn signed_list(credentials: Credentials, now: Instant) {
  endpoint = AwsRuntime.resolve(
    "com.amazonaws.s3#AmazonS3", "ap-northeast-1", [("Bucket", "example-bucket")],
  )
  url = "#{endpoint.url}/?list-type=2"
  AwsRuntime.sign(credentials, endpoint, now, "GET", url, endpoint.headers, Bytes.empty())
}
```

複数の操作で同じ設定を使う場合は、設定作成時に一度だけ `Auth.resolve` を呼びます。
`AwsRuntime.credentials` で固定値から作成することもできます。
`expires_at` が返す期限に達すると署名は失敗します。
更新時は新しい設定を作成してください。

- `default_provider()` は取得を遅延し、環境変数、共有ファイルの静的プロファイル、ECS、EC2 IMDSv2 の順に探索します。
  入力の不足や取得失敗は `ConfigError` です。
  SSO、ロール引き受け、外部コマンドには対応していません。
  メタデータ通信は 1 リクエストあたり 2 秒、64 KiB までで、リダイレクトを追いません。
  `AWS_EC2_METADATA_DISABLED=true` で IMDS 通信を無効化できます。
- `resolve` は Lambda、S3、DynamoDB、Secrets Manager、STS、EC2、CloudWatch のリージョン別エンドポイントを解決します。
  FIPS、デュアルスタック、一般用途の S3 バケットの仮想ホスト形式とパス形式に対応します。
  カスタム URL、グローバルエンドポイント、S3 Express、アクセスポイントなどの未対応設定は `EndpointFailure` です。
- `resolve_rules(rules, signing_name, region, parameters)` は信頼できる AWS モデルの `smithy.rules#endpointRuleSet` を JSON 文字列で受け取り、接続先と署名名、署名リージョンを解決します。
  真偽値は `"true"` / `"false"`、文字列配列は同じキーを入力順に繰り返して渡します。
  Bearer 認証や匿名操作では `signing_name` に空文字を渡し、呼び出し側で SigV4 署名を省略します。
  カスタム URL、追加ヘッダーが必要な接続先、SigV4a 専用の接続先など、未対応のルールに到達すると `EndpointFailure` になります。
- `sign` には送信直前の時刻、エンコード済み URL、統合済みヘッダー、本文のバイト列を渡します。
  認証ヘッダーの競合、重複ヘッダー、接続先の不一致などは `SigningFailure` です。
  成功したら返されたヘッダー全体と同じメソッド、URL、本文で一度だけ送信します。
  署名後の再エンコードやリダイレクト、未署名での再送は避けてください。
  署名済みヘッダーには秘密情報が含まれるため、ログに出力しないでください。

## 検証

```sh
(cd sigv4 && emela check && emela test)
emela pome install
emela check
emela test
(
  cd examples/consumer
  emela pome install
  emela check
  emela test
  AWS_ACCESS_KEY_ID=EXAMPLE AWS_SECRET_ACCESS_KEY=secret AWS_SESSION_TOKEN=session emela run
)
node --test test/*.test.mjs
```

テストには固定時刻、偽の認証情報、ローカル HTTP サーバー、[AWS の SigV4 テストベクトル](https://github.com/awslabs/aws-c-auth/tree/main/tests/aws-signing-test-suite/v4/get-vanilla) を使います。
[別 Pome のテスト](examples/consumer/test/consumer.emel) では署名したリクエストを `Client.TestHttp` で記録します。
生成 SDK のプロトコル変換や実 AWS への送信は検証範囲外です。

[実装仕様](https://github.com/kanaru0928/smithy-emela/blob/4d3347580f3adc0130a0ccbfe576901bc189935b/docs/aws-emela-runtime.md) に合わせ、[AWS モデル](https://github.com/aws/aws-sdk-go-v2/tree/f2a16bcdd62fa0e69a1c2a386c68e54150b63c9d/codegen/sdk-codegen/aws-models) と [パーティション](https://github.com/aws/aws-sdk-go-v2/blob/f2a16bcdd62fa0e69a1c2a386c68e54150b63c9d/internal/endpoints/awsrulesfn/partitions.json) を同一コミットに固定しています。
同版のモデルディレクトリを指定すると、7 操作の存在と対応範囲の接続先を検証できます。

```sh
node scripts/check-models.mjs /path/to/aws-sdk-go-v2/codegen/sdk-codegen/aws-models
```

## 配布

ルートのタグは `v0.2.0`、署名用 Pome のタグは `sigv4/v0.2.0` の形式です。
各タグのバージョンは対応する `Pome.toml` の `version` に合わせます。
ルートを公開する前に、依存する `sigv4` のタグが取得可能であることを確認します。
