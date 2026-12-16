# Documentação de Funcionalidades

Esta pasta reúne a especificação viva de todas as funcionalidades criadas no projeto **Card Duel (Arena Neon)**, organizadas por **subdomínio**.

## Convenção de Organização

Toda nova funcionalidade deve ser registrada em:

```text
Funcionalidades/<Subdominio>/<nome_funcionalidade>.md
```

### Exemplos de Subdomínios
- `Funcionalidades/Regras da batalha/`
- `Funcionalidades/Duelistas e IA/`
- `Funcionalidades/Cartas e Deck/`
- `Funcionalidades/Autenticacao e Progresso/`
- `Funcionalidades/Interface e VFX/`

## Modelo Padrão de Documento

```markdown
# Nome da Funcionalidade

## Objetivo
Descrição curta do propósito da funcionalidade.

## Regras de Negócio
- Lista detalhada das regras, limites, cálculos e casos de borda.

## Fluxo e UX
- Como o usuário interage na interface, feedbacks visuais e registros no histórico.

## Arquivos Impactados
- `caminho/do/arquivo.js`

## Critérios de Verificação
- Cenários testados para validar a funcionalidade.
```
