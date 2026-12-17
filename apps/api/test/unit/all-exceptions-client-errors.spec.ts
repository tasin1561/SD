import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';

/**
 * body-parser errors are the CALLER's doing and carry their own 4xx. As a
 * 500 they reached the system-issues board: "POST
 * /public/tracking/webhooks/carrier-b is failing — BadRequestError:
 * request aborted" was a courier that hung up mid-request (2026-12-17).
 */
function run(exception: unknown) {
  const reported: unknown[] = [];
  const filter = new AllExceptionsFilter({
    reportRequestFailure: async (i: unknown) => {
      reported.push(i);
    },
  } as never);
  let status = 0;
  let body: Record<string, unknown> = {};
  const res = {
    status(s: number) {
      status = s;
      return this;
    },
    json(b: Record<string, unknown>) {
      body = b;
    },
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ method: 'POST', url: '/x', route: { path: '/x' }, requestId: 'r1' }),
      getResponse: () => res,
    }),
  };
  filter.catch(exception, host as never);
  return { status, body, reported };
}

function bodyParserError(type: string, status: number, message: string): Error {
  return Object.assign(new Error(message), {
    name: 'BadRequestError',
    type,
    status,
    statusCode: status,
  });
}

describe('AllExceptionsFilter — body-parser client errors', () => {
  it('a client that hung up is a 400 and NOT a system issue', () => {
    const r = run(bodyParserError('request.aborted', 400, 'request aborted'));
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('REQUEST_ABORTED');
    expect(r.reported).toHaveLength(0);
  });
  it('a body that is not valid JSON is a 400 and not reported', () => {
    const r = run(bodyParserError('entity.parse.failed', 400, 'Unexpected token'));
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('MALFORMED_BODY');
    expect(r.reported).toHaveLength(0);
  });
  it('an oversize body is still a 413', () => {
    expect(run(bodyParserError('entity.too.large', 413, 'too large')).status).toBe(413);
  });
  it('a real bug is still a 500 and is reported', () => {
    const r = run(new TypeError('cannot read x of undefined'));
    expect(r.status).toBe(500);
    expect(r.reported).toHaveLength(1);
  });
});
