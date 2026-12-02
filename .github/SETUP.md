# GitHub Actions Setup Guide

GitHub Actions を使った自動デプロイの設定手順です。

## 必要な GitHub Secrets

以下の Secrets を GitHub リポジトリに設定してください。

### 設定方法
1. GitHub リポジトリページを開く
2. Settings → Secrets and variables → Actions
3. "New repository secret" をクリック
4. 以下の Secrets を追加

### Required Secrets

| Name | Description | Example |
|------|-------------|---------|
| `CLOUDFRONT_DISTRIBUTION_ID` | CloudFront Distribution ID | `E1CKI3CQJ4ZQBM` |

The production workflow references the dedicated IAM role ARN directly; an ARN is not a secret. Its trust policy should restrict the GitHub subject to the `main` branch.

## AWS IAM Role 設定 (OIDC)

### 1. IAM Identity Provider を作成

```bash
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1
```

### 2. IAM Role を作成

Trust Policy (`github-actions-trust-policy.json`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::843925270284:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
        "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
        "token.actions.githubusercontent.com:sub": "repo:kumagaias/rsspresso:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

Role を作成:

```bash
aws iam create-role \
  --role-name GitHubActionsRole \
  --assume-role-policy-document file://github-actions-trust-policy.json
```

### 3. IAM Policy をアタッチ

必要な権限:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::rsspresso-lambda-prd-843925270284/*",
        "arn:aws:s3:::rsspresso-web-prd/*",
        "arn:aws:s3:::rsspresso-web-prd"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "lambda:UpdateFunctionCode",
        "lambda:GetFunction"
      ],
      "Resource": [
        "arn:aws:lambda:ap-northeast-1:843925270284:function:rsspresso-api-prd",
        "arn:aws:lambda:ap-northeast-1:843925270284:function:rsspresso-scheduler-prd"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "cloudfront:CreateInvalidation",
        "cloudfront:GetInvalidation"
      ],
      "Resource": "arn:aws:cloudfront::843925270284:distribution/E1CKI3CQJ4ZQBM"
    }
  ]
}
```

Policy を作成してアタッチ:

```bash
aws iam put-role-policy \
  --role-name GitHubActionsRole \
  --policy-name GitHubActionsDeployPolicy \
  --policy-document file://github-actions-deploy-policy.json
```

## ワークフローの動作

### `deploy.yml` (main ブランチへの push)

1. **Test**: ユニットテスト、セキュリティ監査
2. **Deploy Backend**: API Lambda と Scheduler Lambda をデプロイ
3. **Deploy Frontend**: S3 にアップロード、CloudFront キャッシュ無効化
4. **Notify**: デプロイ結果のサマリー

### `pr.yml` (Pull Request)

1. **Test**: ユニットテスト、セキュリティ監査
2. **Terraform Validation**: バックエンドを初期化せずに構文を検証。状態がローカルにあるため、PR上の plan はリモートstate移行後に有効化
3. **Build Check**: ビルドが通るか確認

## 手動実行

GitHub Actions タブから "Deploy to Production" ワークフローを選択し、"Run workflow" で手動実行できます。

## トラブルシューティング

### 認証エラー

```
Error: Failed to assume role
```

→ IAM Role の Trust Policy を確認してください。リポジトリ名が正しいか確認。

### Lambda 更新エラー

```
Error: Access Denied
```

→ IAM Policy で Lambda の UpdateFunctionCode 権限があるか確認。

### CloudFront 無効化エラー

```
Error: User is not authorized to perform: cloudfront:CreateInvalidation
```

→ IAM Policy で CloudFront の CreateInvalidation 権限があるか確認。

## 参考リンク

- [GitHub Actions OIDC with AWS](https://docs.github.com/en/actions/deployment/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services)
- [AWS IAM OIDC Provider](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html)
