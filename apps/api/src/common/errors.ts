import { HttpException, type ValidationError } from '@nestjs/common';

/** Код помилки перекладає сайт, тому API не містить текстів для людей. */
export class ApiError extends HttpException {
  constructor(status: number, code: string, fields?: Record<string, string>) {
    super({ code, ...(fields && { fields }) }, status);
  }
}

export const notFound = () => new ApiError(404, 'not_found');
export const forbidden = () => new ApiError(403, 'forbidden');

export function validationError(errors: ValidationError[]) {
  const fields: Record<string, string> = {};
  const walk = (list: ValidationError[], prefix = '') => {
    for (const error of list) {
      const path = prefix + error.property;
      if (error.constraints) fields[path] = Object.keys(error.constraints)[0];
      if (error.children?.length) walk(error.children, `${path}.`);
    }
  };
  walk(errors);
  return new ApiError(400, 'validation', fields);
}

/** Drizzle загортає помилку бази й дописує параметри запиту, а там можуть бути особисті дані. */
export function rootCause(exception: unknown): Error {
  const error = exception instanceof Error ? exception : new Error(String(exception));
  return error.cause instanceof Error ? error.cause : error;
}
