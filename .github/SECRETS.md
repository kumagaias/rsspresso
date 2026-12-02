# GitHub Secrets 設定手順

IAM Role の作成が完了しました。次に GitHub Secrets を設定してください。

## 設定する Secrets

以下の 3 つの Secrets を GitHub リポジトリに追加します。

### 1. AWS_ROLE_ARN
```
arn:aws:iam::843925270284:role/GitHubActionsRole
```

### 2. AWS_ACCOUNT_ID
```
843925270284
```

### 3. CLOUDFRONT_DISTRIBUTION_ID
```
E1CKI3CQJ4ZQBM
```

## 設定方法

### Web UI から設定 (推奨)

1. ブラウザで以下の URL を開く:
   ```
   https://github.com/kumagaias/rsspresso/settings/secrets/actions
   ```

2. **New repository secret** をクリック

3. 上記の 3 つの Secrets を追加
   - Name: `AWS_ROLE_ARN`
   - Secret: `arn:aws:iam::843925270284:role/GitHubActionsRole`
   
   同様に `AWS_ACCOUNT_ID` と `CLOUDFRONT_DISTRIBUTION_ID` も追加

### GitHub CLI から設定

```bash
# GitHub CLI にログイン
gh auth login -h github.com

# Secrets を設定
cd /Users/akihisakumagai/Work/rsspresso
gh secret set AWS_ROLE_ARN --body "arn:aws:iam::843925270284:role/GitHubActionsRole"
gh secret set AWS_ACCOUNT_ID --body "843925270284"
gh secret set CLOUDFRONT_DISTRIBUTION_ID --body "E1CKI3CQJ4ZQBM"
```

## 確認

Secrets が設定されたら:

```bash
gh secret list
```

以下のように表示されれば OK:

```
AWS_ACCOUNT_ID               Updated 2024-XX-XX
AWS_ROLE_ARN                 Updated 2024-XX-XX
CLOUDFRONT_DISTRIBUTION_ID   Updated 2024-XX-XX
```

## 次のステップ

Secrets の設定が完了したら、GitHub Actions が自動的に動作します:

1. **main ブランチへの push**: 自動デプロイが実行されます
2. **Pull Request**: テストと Terraform plan が実行されます
3. **手動実行**: Actions タブから "Deploy to Production" を選択して Run workflow

## トラブルシューティング

### "Resource not accessible by integration" エラー

→ リポジトリの Settings → Actions → General → Workflow permissions で "Read and write permissions" を有効にしてください。

### "Failed to assume role" エラー

→ IAM Role の Trust Policy を確認してください:

```bash
aws iam get-role --role-name GitHubActionsRole --query 'Role.AssumeRolePolicyDocument'
```

リポジトリ名 `kumagaias/rsspresso` が正しいか確認してください。
