# Roadmap e dívidas técnicas

## Fases do produto

| Fase | Escopo | Situação |
|---|---|---|
| 1. Base | Auth, perfis, multi-tenant, cadastros (paciente, solicitante, exame, material, convênio, preços) | Implementada (não executada contra banco) |
| 2. Atendimento | Orçamento → pedido, pagamentos simples | Implementada (idem) |
| 3. Laboratório | Coleta, amostras com código de barras, digitação, flags, liberação imutável, laudo imprimível | Implementada (idem) |
| 4. Portal e mensagens | Portal do paciente (login por CPF + data de nascimento ou link), envio de laudo por WhatsApp/e-mail, notificações | Não iniciada |
| 5. Financeiro e convênios | Parcelas, juros/multas, renegociação, lotes de faturamento, TISS | Não iniciada |
| 6. Gestão | Metas, dashboards avançados, NPS, exportações Excel, webhooks/integrações | Não iniciada |

## Fase 4: sugestões

- **WhatsApp:** usar a **Cloud API oficial da Meta** com templates aprovados (lembrete de coleta, laudo disponível). Evitar gateways não oficiais para dados de saúde (risco de banimento do número e de segurança).
- **Fila:** BullMQ + Redis para envios, geração de PDF e retentativas. Cada envio gravado numa tabela de mensagens com identificador para não duplicar.
- **PDF do laudo:** Gotenberg (HTML → PDF) em vez de imprimir pelo navegador, com laudo armazenado em S3 (região São Paulo).
- **Portal do paciente:** autenticação própria, separada dos usuários do laboratório; acesso a laudo sempre auditado.

## Dívidas técnicas conhecidas

1. **Executar e corrigir a API contra um banco real** (primeira tarefa; ver README).
2. Testes de integração (supertest + banco de teste) cobrindo isolamento entre laboratórios, perfis e o fluxo coleta → resultado → liberação.
3. Row Level Security no PostgreSQL como segunda barreira de isolamento de tenant.
4. Refresh token e/ou sessão em cookie `httpOnly` (hoje o token fica em `localStorage`), 2FA para perfis administrativos, política de senha e bloqueio por tentativas.
5. Amostras: recebimento/rejeição de amostra (campos e status já existem no schema, sem tela/rota).
6. Controle de qualidade interno (calibradores/controles, gráficos de Levey-Jennings) e integração com analisadores (HL7/ASTM).
7. Laudos com grupos/seções (hemograma), cálculos entre analitos, valores críticos com notificação e resultados anteriores para comparação.
8. Backup/retenção, monitoramento e logs estruturados.
9. Dockerfiles e pipeline de CI/CD (build, typecheck, testes, `prisma migrate deploy`).
10. `TZ=America/Sao_Paulo` no servidor (o painel usa "hoje" no fuso do processo).
