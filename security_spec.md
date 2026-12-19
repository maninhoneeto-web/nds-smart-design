# Especificação de Segurança — NDS SMART DESIGN

## Invariantes de Dados
1. Todo documento em `clients`, `projects`, `equipment` e `proposals` pertence exclusivamente ao `ownerId` igual a `request.auth.uid`.
2. Nenhuma operação de leitura ou escrita é permitida sem autenticação com `request.auth.token.email_verified == true`.
3. `ownerId`, `id` e `createdAt` são imutáveis após a criação.
4. `createdAt` e `updatedAt` devem corresponder estritamente ao timestamp do servidor (`request.time`).
5. Consultas `list` exigem validação direta em `resource.data.ownerId == request.auth.uid`.
6. Todos os IDs de caminho seguem `^[a-zA-Z0-9_\-]+$` com tamanho máximo de 128 caracteres.
7. Campos de texto possuem limites explícitos de `.size()` e listas de itens possuem validação de tamanho máximo para evitar exaustão de recursos.

## Payloads Adversariais (Dirty Dozen)
1. Criação de `clients` com `ownerId` de outro usuário → `PERMISSION_DENIED`.
2. Leitura `get` de `clients/{id}` pertencente a outro usuário → `PERMISSION_DENIED`.
3. Listagem `list` sem filtro `where('ownerId', '==', uid)` → `PERMISSION_DENIED`.
4. Atualização de `projects/{id}` tentando alterar `ownerId` → `PERMISSION_DENIED`.
5. Criação de `projects/{id}` com campo sombra `isAdmin: true` → `PERMISSION_DENIED`.
6. Criação de `projects/{id}` com `id` de 500 caracteres ou caracteres inválidos → `PERMISSION_DENIED`.
7. Criação de `projects/{id}` com `createdAt` forjado no cliente → `PERMISSION_DENIED`.
8. Atualização de `equipment/{id}` com `email_verified == false` → `PERMISSION_DENIED`.
9. Criação de `proposals/{id}` com `planTier` inválido (`"gratis"`) → `PERMISSION_DENIED`.
10. Atualização de `clients/{id}` tentando sobrescrever `createdAt` → `PERMISSION_DENIED`.
11. Acesso a coleção inexistente `/secrets/doc` (default deny) → `PERMISSION_DENIED`.
12. Criação de `projects/{id}` com `projectTitle` excedendo 180 caracteres → `PERMISSION_DENIED`.
