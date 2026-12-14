import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './env';
import { AppError, errorHandler } from './errors';
import { authenticate, requireRole, requireTenant } from './middleware';
import { auditRouter, dashboardRouter, tenantsRouter, usersRouter } from './modules/admin';
import { authRouter } from './modules/auth';
import { examsRouter } from './modules/exams';
import { labRouter } from './modules/lab';
import { budgetsRouter, ordersRouter, pricingRouter } from './modules/orders';
import {
  insurancesRouter,
  materialsRouter,
  patientsRouter,
  requestersRouter,
} from './modules/registry';

export const app = express();
app.disable('x-powered-by');
if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/auth', authRouter);

// tudo abaixo exige autenticação
app.use(authenticate);
app.use('/tenants', requireRole('SUPER_ADMIN'), tenantsRouter);

// tudo abaixo exige usuário de um laboratório
app.use(requireTenant);
app.use('/dashboard', dashboardRouter);
app.use('/patients', patientsRouter);
app.use('/requesters', requestersRouter);
app.use('/materials', materialsRouter);
app.use('/health-insurances', insurancesRouter);
app.use('/exams', examsRouter);
app.use('/pricing', pricingRouter);
app.use('/budgets', budgetsRouter);
app.use('/orders', ordersRouter);
app.use('/lab', labRouter);
app.use('/users', usersRouter);
app.use('/audit', auditRouter);

app.use((_req, _res, next) => next(new AppError(404, 'Rota não encontrada')));
app.use(errorHandler);
