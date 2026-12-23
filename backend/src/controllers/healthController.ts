import type { Request, Response } from 'express'

export function getHealth(_req: Request, res: Response) {
  res.status(200).json({
    status: 'ok',
    uptime: Math.round(process.uptime() * 100) / 100,
  })
}
