import { changePasswordSchema, loginSchema } from '@rmlab/shared';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { audit } from '../audit';
import { prisma } from '../db';
import { env } from '../env';
import { AppError, ah } from '../errors';
import { authenticate } from '../middleware';

export const authRouter = Router();

// hash fictício para igualar o tempo de resposta quando o e-mail não existe
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 12);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas de login. Tente novamente em alguns minutos.' },
});

function publicUser(u: any) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    councilType: u.councilType,
    councilNumber: u.councilNumber,
    councilState: u.councilState,
    tenant: u.tenant ? { id: u.tenant.id, name: u.tenant.name } : null,
  };
}

authRouter.post(
  '/login',
  loginLimiter,
  ah(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, include: { tenant: true } });
    const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid || !user.active) {
      await audit(req, 'LOGIN_FAILED', 'User', null, { email: email.toLowerCase() });
      throw new AppError(401, 'E-mail ou senha inválidos');
    }
    if (user.tenant && !user.tenant.active) throw new AppError(403, 'Laboratório inativo. Contate o suporte.');

    const token = jwt.sign({ role: user.role }, env.JWT_SECRET, {
      subject: user.id,
      algorithm: 'HS256',
      expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    });
    req.auth = { userId: user.id, tenantId: user.tenantId, role: user.role };
    await audit(req, 'LOGIN', 'User', user.id);
    res.json({ token, user: publicUser(user) });
  }),
);

authRouter.get(
  '/me',
  authenticate,
  ah(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId }, include: { tenant: true } });
    res.json(publicUser(user));
  }),
);

authRouter.post(
  '/change-password',
  authenticate,
  ah(async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new AppError(400, 'Senha atual incorreta');
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } });
    await audit(req, 'PASSWORD_CHANGE', 'User', user.id);
    res.status(204).end();
  }),
);
