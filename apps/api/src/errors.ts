import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Encaminha rejeições de handlers async para o errorHandler. */
export const ah =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(422).json({
      error: 'Dados inválidos',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Já existe um registro com esses dados' });
    if (err.code === 'P2025') return res.status(404).json({ error: 'Registro não encontrado' });
    if (err.code === 'P2003') return res.status(409).json({ error: 'Registro vinculado a outros dados' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Erro interno do servidor' });
};
