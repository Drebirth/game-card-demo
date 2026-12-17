# Painel Admin (React) e Controle de Roles

## Objetivo
Disponibilizar um **Painel Administrativo em React** (`/admin`) para visualizar jogadores cadastrados, gerenciar permissões (**Roles** `player` e `admin`), bloquear/reativar acessos, resetar senhas com revogação imediata de sessões e excluir contas, garantindo também um usuário **Admin** padrão desde a inicialização do banco.

---

## Regras de Negócio

### 1. Roles e Permissões (`roles` e `users.role`)
- **`player` (`Jogador`)**: papel padrão de novos registros; acessa o jogo, coleção, decks e duelos.
- **`admin` (`Administrador`)**: todas as permissões de `player` + acesso ao **Estúdio de Cartas** (criação/edição/exclusão de cartas), às rotas `/api/admin/*` e ao Painel Admin (`/admin`).
- A tabela `roles` é populada de forma idempotente pelo seed (`src/db/seed.js`).

### 2. Admin Padrão
- Criado automaticamente pelo seed caso o usuário `admin` ainda não exista:
  - **Username**: `admin` (o login normaliza maiúsculas/minúsculas, aceitando `Admin` ou `admin`)
  - **Nome de exibição**: `Admin`
  - **Senha padrão**: `Discipline@1` (configurável via `DEFAULT_ADMIN_PASSWORD` no `.env`)
  - **Role**: `admin`
- O seed nunca sobrescreve a senha do `admin` se a conta já existir.

### 3. Segurança e Revogação Imediata de Sessões (`token_version`, `is_active`)
- Cada JWT assina `tv` (`tokenVersion`) e `role`.
- O middleware `createRequireAuth(prisma)` valida o JWT e consulta o usuário no banco a cada requisição autenticada:
  - Se o usuário foi **excluído**: retorna `401`.
  - Se `isActive === false` (**acesso bloqueado**): retorna `403` no ato e também bloqueia novos logins em `POST /api/auth/login`.
  - Se `tokenVersion` divergir do banco (após bloqueio, rebaixamento de `admin` para `player`, reset de senha ou troca de senha): retorna `401` imediatamente.

### 4. Regras de Proteção nas Ações Admin (`/api/admin/*`)
- **Auto-proteção**: o administrador logado não pode alterar a própria role, bloquear a própria conta nem excluir a própria conta (`400`).
- **Último Admin Ativo**: o sistema impede rebaixar, bloquear ou excluir o último usuário com `role === 'admin'` e `isActive === true` (`400`).
- **Reset de Senha**:
  - Permite definir senha manual (`4` a `100` caracteres) ou gerar senha temporária aleatória (`crypto.randomInt`, `10` caracteres).
  - Incrementa `tokenVersion` (encerra todas as sessões antigas).
  - Por padrão marca `mustChangePassword = true`, exigindo que o usuário defina uma nova senha pessoal via `POST /api/auth/change-password` ao entrar no jogo.

---

## Fluxo e UX
1. **Acesso ao Painel (`/admin`)**:
   - Servido pelo Express em `/admin` a partir do build React (`admin/` → `public/admin/`).
   - Usuários com `role === 'admin'` também enxergam o atalho **🛡️ Painel Admin** no Lobby principal.
   - Possui tela de login própria no `/admin` e reaproveita a sessão JWT do navegador quando já autenticado como administrador.
2. **Gestão de Usuários**:
   - Cartões de resumo: Total Cadastrados, Acessos Ativos, Acessos Bloqueados e Administradores.
   - Filtros combinados por busca (nome/`@username`), Role e Status.
   - Ações por linha: seletor de Role, **Bloquear / Reativar**, **Resetar Senha** (modal com opção manual, geração temporária e botão *Copiar*) e **Excluir** (modal de confirmação).
3. **Troca Obrigatória de Senha no Jogo**:
   - Quando `mustChangePassword === true`, após login ou restauração de sessão, o jogo exibe o modal obrigatório `#change-password-modal` antes de liberar o Lobby.

---

## Arquivos Impactados
- **Banco e Seed**: `prisma/schema.prisma`, `src/db/database.js`, `src/db/seed.js`
- **Backend / API**: `src/middleware/auth.js`, `src/routes/auth.js`, `src/routes/admin.js`, `src/routes/cards.js`, `src/routes/deck.js`, `src/routes/duels.js`, `src/app.js`
- **Painel React (`admin/`)**: `admin/package.json`, `admin/vite.config.js`, `admin/index.html`, `admin/src/{main.jsx,App.jsx,api.js,styles.css}`, `admin/src/components/{AdminLogin,StatsBar,UserTable,ResetPasswordModal,ConfirmDeleteModal}.jsx`
- **Jogo Principal (`public/`)**: `public/js/api.js`, `public/js/ui/lobby.js`, `public/js/main.js`, `public/index.html`, `public/css/styles.css`
- **Configuração**: `package.json`, `.gitignore`

---

## Critérios de Verificação
1. Checagem `node --check` em todos os arquivos `.js` do backend e frontend vanilla.
2. `npm run admin:build` compilando o Painel React para `public/admin/` sem erros.
3. `npx prisma db push`, `npx prisma generate` e `npm run seed` mantendo usuários anteriores intactos e criando roles + `admin` padrão (`Admin` / `Discipline@1`).
4. Testes automatizados em banco SQLite temporário cobrindo: login `Admin` / `Discipline@1`, bloqueio `403` para não-admins, listagem/filtros, alteração de role, bloqueio/reativação com revogação instantânea de JWT, reset de senha + `POST /api/auth/change-password`, exclusão com proteção do último admin e resposta `200` em `GET /admin`.
