---
name: "Card Duel — Arena Neon"
description: "Sistema de design cyberpunk dark futurista limpo e elegante para o jogo estratégico de cartas colecionáveis 1v1 Card Duel — Arena Neon."
---

## Overview

**Card Duel — Arena Neon** é um sistema de design cyberpunk dark futurista, limpo, tático e de alta legibilidade, projetado para duelos estratégicos de cartas colecionáveis 1v1 em tempo real. A estética combina superfícies escuras profundas com brilhos radiais sutis em ciano e magenta, bordas finas translúcidas e acentos neon semânticos que separam instantaneamente Monstros/Combate (dourado âmbar), Magias/Ação Principal (ciano neon) e Armadilhas/Oponente (magenta neon/roxo).

## Colors

A paleta preserva integralmente as cores especificadas para a Arena Neon, garantindo contraste WCAG AA em todos os pares de texto e superfície:

- **Fundo & Superfícies:** `#070b14` (fundo principal com brilhos radiais ciano e magenta sutis), `#101728` (superfícies e painéis com cantos de 14px) e `#0b1120` (slots internos e campos).
- **Tipografia:** `#f1f5f9` para texto principal e `#94a3b8` para texto secundário e metadados.
- **Semântica Neon:** Dourado âmbar (`#f59e0b` / `#d97706`) para Monstros e Combate; Ciano neon (`#06b6d4` / `#38bdf8` / `#0284c7`) para Magias e Ação Principal; Magenta neon e Roxo (`#d946ef` / `#a855f7`) para Armadilhas e Oponente; Sucesso (`#22c55e`), Perigo (`#ef4444`) e Alerta/Efeito Especial (`#fbbf24`).

```yaml
colors:
  ground: "#070b14"
  surface: "#101728"
  surface-slot: "#0b1120"
  surface-elevated: "#162036"
  on-surface: "#f1f5f9"
  on-surface-muted: "#94a3b8"
  outline: "#334155"
  outline-subtle: "#1e293b"
  primary: "#06b6d4"
  primary-bright: "#38bdf8"
  primary-deep: "#0284c7"
  on-primary: "#070b14"
  primary-container: "#082f49"
  on-primary-container: "#e0f2fe"
  secondary: "#f59e0b"
  secondary-deep: "#d97706"
  on-secondary: "#070b14"
  secondary-container: "#451a03"
  on-secondary-container: "#fef3c7"
  tertiary: "#d946ef"
  tertiary-purple: "#a855f7"
  on-tertiary: "#070b14"
  tertiary-container: "#3b0764"
  on-tertiary-container: "#fae8ff"
  success: "#22c55e"
  on-success: "#070b14"
  danger: "#ef4444"
  on-danger: "#070b14"
  warning: "#fbbf24"
  on-warning: "#070b14"
```

## Typography

A tipografia utiliza **Inter** (sans-serif geométrica moderna) para títulos, rótulos e textos de interface, combinada com **Chivo Mono** para valores numéricos tabulares (PV, ATK/DEF, códigos de sala e marcadores de turno `[T5]`).

```yaml
typography:
  display-md:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: "Inter"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0em
  body-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0em
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 17px
    letterSpacing: 0em
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.04em
  mono-md:
    fontFamily: "Chivo Mono"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.02em
  mono-sm:
    fontFamily: "Chivo Mono"
    fontSize: 10px
    fontWeight: 600
    lineHeight: 13px
    letterSpacing: 0.03em
```

## Layout & Spacing

A tela principal de duelo desktop (`1440x900`) organiza-se em uma topbar horizontal arredondada seguida por um grid assimétrico de duas colunas: mesa de duelo à esquerda (~75% da largura útil) e painel lateral direito fixo de `320px` (Inspetor de Carta + Histórico do Duelo). Todo o espaçamento segue uma escala modular de `4px` / `8px` para manter alinhamento rígido entre os 5 slots de Monstros, 5 slots de Magias/Armadilhas, HUDs dos duelistas e barra de ação central.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  page-margin: 16px
```

## Elevation & Depth

Os painéis (`#101728`) destacam-se do fundo (`#070b14`) por meio de bordas finas translúcidas (`rgba(148, 163, 184, 0.2)`), cantos arredondados de `14px` e sombras profundas suaves (`0 14px 34px rgba(2, 6, 23, 0.65)`). Slots vazios (`#0b1120`) utilizam bordas internas discretas para sugerir rebaixo tático, enquanto cartas em campo e botões principais recebem brilho neon direcionado de acordo com sua categoria semântica (âmbar, ciano ou magenta).

## Shapes

Os painéis principais, HUDs e cards de inspeção adotam raio padrão de `14px`. Cartas e slots internos usam `10px` (`inner ≈ outer - padding`), enquanto badges e controles de topbar utilizam pílulas (`9999px`).

```yaml
rounded:
  xs: 6px
  sm: 10px
  DEFAULT: 14px
  md: 14px
  lg: 18px
  full: 9999px
```

## Motion & Micro-interaction

As transições são rápidas e táticas: seleção de carta, hover em slots e troca de fase respondem em `140ms` usando apenas `transform`, `opacity` e `box-shadow`/`border-color`, sem animações que causem reflow de layout.

```yaml
motion:
  state-change:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  card-focus:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Toda a interface é redigida em **Português do Brasil (PT-BR)** com tom estratégico, direto e imersivo. Termos do jogo permanecem consistentes em toda a arena: `PV` (Pontos de Vida), `ATK` / `DEF`, `Fase Principal`, `Fase de Batalha`, `Reviravolta`, `Efeito Especial`, `Inspetor de Carta` e `Histórico do Duelo`. Ações de botão usam verbos claros (`Encerrar Turno`, `Render-se`, `Voltar ao Lobby`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
