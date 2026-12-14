# RM Lab

Sistema de gestão para **laboratórios de análises clínicas**, multi-tenant (um banco, vários laboratórios), no padrão de monorepo TypeScript: **Next.js + Express + Prisma + PostgreSQL**.

Reescrito do zero a partir do domínio de um LIS/CRM existente (nenhum código ou asset do sistema original foi copiado).

## Estado atual (leia antes de usar)

Este pacote é a **base funcional das Fases 1 a 3** do roadmap (cadastros, atendimento, bancada e laudo). **Não é um sistema pronto para produção.**

| O que foi verificado ao gerar este pacote | Resultado |
|---|---|
| Front: `tsc` + `next build` (18 rotas) | OK |
| Lógica pura: CPF, schemas Zod, faixas de referência, flags de resultado (`npm test`) | OK |
| API: compilação (`tsc`) contra o cliente Prisma | **Não verificado** |
| API rodando contra um PostgreSQL real (migration, seed, fluxo ponta a ponta) | **Não verificado** |

O ambiente onde o pacote foi gerado não conseguia baixar os motores do Prisma, então a API nunca foi compilada com os tipos gerados nem executada com banco. Na primeira execução, rode `npm run typecheck` e o fluxo abaixo; é possível que apareçam pequenos erros de tipo ou de query a corrigir.

## Pré-requisitos

Node 20+, Docker (para o PostgreSQL local).

## Primeira execução

```bash
npm install
cp apps/api/.env.example apps/api/.env          # defina JWT_SECRET (>= 32 caracteres)
cp apps/web/.env.example apps/web/.env.local
npm run db:up                                   # PostgreSQL 16 em Docker
npm run db:migrate                              # cria a migration inicial (prisma migrate dev --name init)
npm run db:seed                                 # laboratório e usuários de demonstração
npm run typecheck && npm test                   # confirme que tudo compila
npm run dev:api                                 # http://localhost:3333
npm run dev:web                                 # http://localhost:3000
```

Commite a pasta `apps/api/prisma/migrations` gerada. Em produção use `npm run db:deploy`.

### Usuários de demonstração (senha = `SEED_PASSWORD`, padrão `Trocar@123`)

| E-mail | Perfil |
|---|---|
| super@rmlab.local | Super admin (gerencia laboratórios) |
| admin@demo.local | Administrador |
| atendente@demo.local | Atendimento |
| analista@demo.local | Analista (tem registro profissional fictício, necessário para liberar laudos) |
| financeiro@demo.local | Financeiro |

**Troque todas as senhas e remova os usuários de demonstração antes de qualquer uso real.** Os valores de referência do seed são exemplos: o responsável técnico deve validá-los.

## Fluxo de ponta a ponta

1. Cadastros: pacientes, solicitantes, materiais, exames (com analitos e faixas de referência por sexo/idade), convênios e tabela de preços.
2. Orçamento → aprovação gera o **pedido** (ou crie o pedido direto). Preço particular = preço base; convênio = tabela do convênio.
3. Pagamentos no pedido (saldo controlado).
4. **Coleta**: gera uma amostra com código de barras por material e libera os itens para a bancada.
5. **Bancada**: digitação de resultados; o sistema aplica a faixa de referência pelo sexo e idade do paciente e marca baixo/alto.
6. **Liberação**: exige usuário com registro profissional; grava versão **imutável** do laudo. Retificação reabre o item (com motivo) e gera nova versão, preservando a anterior.
7. Laudo imprimível (Imprimir / Salvar PDF no navegador).
8. Auditoria de acessos e alterações, incluindo leitura de dados de pacientes e laudos.

## Arquitetura

```
apps/api      Express + Prisma (REST), JWT, RBAC, multi-tenant, auditoria
apps/web      Next.js 14 (App Router), telas por perfil
packages/shared  Schemas Zod, enums e rótulos compartilhados (fonte única de validação)
```

- **Multi-tenant:** todo dado de negócio tem `tenantId`. `req.db` é um cliente Prisma "preso" ao laboratório do usuário (extensão em `src/db.ts` injeta `tenantId` em leituras, atualizações e exclusões). Criações aninhadas precisam informar `tenantId` explicitamente. Próximo endurecimento recomendado: Row Level Security no PostgreSQL.
- **Autenticação:** JWT (HS256) + recarga do usuário a cada requisição (desativar um usuário ou laboratório vale imediatamente). Login com rate limit.
- **Perfis:** SUPER_ADMIN (só gerencia laboratórios), ADMIN, ATENDENTE, ANALISTA, FINANCEIRO. Cada rota declara seus perfis (`requireRole`).
- **Sem exclusão física** de cadastros: apenas ativar/desativar. Exame já usado em pedido não tem a estrutura de resultados alterada.
- **Dinheiro:** `Decimal` no banco e na API.
- **Numeração:** pedidos, orçamentos e amostras têm contador sequencial por laboratório, atômico.

## Rotas principais da API

`POST /auth/login` · `GET /dashboard` · CRUD `/patients` `/requesters` `/materials` `/health-insurances` (+ `/:id/prices`) `/exams` · `POST /pricing/preview` · `/budgets` (+ `/:id/approve`, `/:id/cancel`) · `/orders` (+ `/:id/payments`, `/:id/collect`, `/:id/cancel`) · `/lab/worklist` `/lab/items/:id` (+ `/results`, `/release`, `/reopen`, `/report`) · `/users` · `/audit` · `/tenants` (super admin).

## Conformidade (pontos de atenção, não aconselhamento jurídico)

- **LGPD:** dados de saúde são dados sensíveis. Hospede no Brasil (ex.: AWS São Paulo, com S3 na mesma região para arquivos futuros), mantenha RIPD e política de retenção, e revise o registro do consentimento (hoje há um carimbo `lgpdConsentAt` no cadastro do paciente).
- **Regulação do laboratório clínico (Anvisa) e TISS (ANS):** rastreabilidade de amostra, controle de qualidade, assinatura do responsável técnico e trilha de auditoria devem ser validados com o responsável técnico do laboratório e com a norma vigente. O sistema entrega rastreabilidade de amostra, liberação com registro profissional e auditoria; **não** implementa controle de qualidade interno, TISS nem integração com equipamentos.
- A trilha de auditoria não guarda dados clínicos, apenas identificadores e nomes de campos.

## O que ainda falta

Veja [docs/ROADMAP.md](docs/ROADMAP.md).
