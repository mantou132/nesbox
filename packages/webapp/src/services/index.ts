import { expireSession, isExpiredProfile } from 'src/auth';
import { configure } from 'src/configure';
import { i18n } from 'src/i18n/basic';
import { logger } from 'src/logger';
import { errorCodeMap, graphqlErrorMap, grpcCommonErrorMap } from 'src/services/error';
import { SubscriptionClient } from 'subscriptions-transport-ws';

const API_BASE = process.env.API_BASE || '/api';
export const AI_BASE = process.env.AI_BASE || 'https://nesbox.709922234.workers.dev';
const ENDPOINT = '/graphql';

interface Res<R> {
  errors?: Error[];
  data: R;
}

const jsonMessageReviver = (_: string, value: any) => (value === null ? undefined : value);

const checkUser = () => {
  const { profile } = configure;
  if (!profile || isExpiredProfile(profile)) {
    expireSession();
    throw null;
  }
  return profile;
};

export async function request<Result, InputVar>(
  query: string,
  variables: InputVar,
  options: { ignoreError?: boolean; signal?: AbortSignal; skipAuth?: boolean; endpoint?: string } = {},
) {
  const profile = options.skipAuth ? configure.profile : checkUser();

  // wrap error
  try {
    const operationName = query.match(/(?:query|mutation)\s+(\w*)(\s|\()/)?.[1];
    let res: Response;
    let body: string;
    try {
      const endpoint = `${API_BASE}${options.endpoint || ENDPOINT}`;
      const url = `${endpoint}?operationName=${operationName}`;
      const headers = new Headers({
        'Content-Type': 'application/json',
        'X-Request-ID': crypto.randomUUID(),
      });
      if (profile) {
        headers.set('Authorization', `Bearer ${profile.token}`);
      }
      res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, variables: variables || {} }),
        signal: options.signal,
      });
      body = await res.text();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw null;
      } else {
        logger.error(err);
        // network error or sop/csp error
        throw new Error(i18n.get(errorCodeMap[0]!));
      }
    }

    if (!options.skipAuth) {
      // 退出或重新登录后，丢弃旧会话的响应。
      if (profile !== configure.profile) throw null;
      if (res.status === 401) {
        expireSession();
        throw null;
      }
    }
    if (res.status === 0) throw new Error(i18n.get(errorCodeMap[0]!));

    const httpError = () =>
      new Error(i18n.get(errorCodeMap[res.status] || errorCodeMap[res.status >= 500 ? 500 : 400]!));
    let result: Res<Result>;
    try {
      result = JSON.parse(body, jsonMessageReviver);
    } catch {
      logger.error('Invalid GraphQL response', operationName, res.status, res.headers.get('content-type'));
      if (!res.ok) throw httpError();
      throw new Error(i18n.get(errorCodeMap[500]!));
    }
    const { errors, data } = result;
    if (errors) {
      throw new AggregateError(
        errors.map((err) => {
          const { message, extensions } = err as Error & { extensions?: { code: number } };
          const i18nMsg = extensions && (graphqlErrorMap[extensions.code] || grpcCommonErrorMap[extensions.code]);
          return new Error(i18nMsg ? i18n.get(i18nMsg) : message);
        }),
      );
    }
    if (!res.ok) throw httpError();
    return data;
  } catch (error) {
    throw options.ignoreError ? null : error;
  }
}

export function subscribe<Result, InputVar = Record<string, any>>(
  query: string,
  variables?: InputVar,
): AsyncIterableIterator<Result> {
  const client = new SubscriptionClient(
    `${new URL(API_BASE, location.origin).href.replace(/\/$/, '').replace('http', 'ws')}/subscriptions`,
    {
      reconnect: true,
      reconnectionAttempts: Infinity,
      connectionParams: {
        Authorization: `Bearer ${checkUser().token}`,
      },
    },
  );

  let deferred: {
    resolve: (done: boolean) => void;
    reject: (err: unknown) => void;
  } | null = null;
  const pending: Result[] = [];
  let throwMe: unknown = null,
    done = false;
  const observable = client.request({
    query,
    variables: variables || {},
  });

  const dispose = observable.subscribe({
    next: (msg) => {
      msg.data && pending.push(JSON.parse(JSON.stringify(msg.data), jsonMessageReviver) as Result);
      deferred?.resolve(false);
    },
    error: (err) => {
      throwMe = err;
      deferred?.reject(throwMe);
    },
    complete: () => {
      done = true;
      deferred?.resolve(true);
    },
  });

  return {
    [Symbol.asyncIterator]() {
      return this;
    },
    async next() {
      if (done) return { done: true, value: undefined };
      if (throwMe) throw throwMe;
      if (pending.length) return { value: pending.shift()! };
      return (await new Promise<boolean>((resolve, reject) => (deferred = { resolve, reject })))
        ? { done: true, value: undefined }
        : { value: pending.shift()! };
    },
    async return() {
      dispose.unsubscribe();
      client.close();
      return { done: true, value: undefined };
    },
  };
}

export async function* eventStream(input: string | URL | Request, init?: RequestInit) {
  const res = await fetch(input, init);
  if (!res.body) throw new Error('invalid method');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) return;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6);
      if (data === '[DONE]') return;
      yield JSON.parse(data);
    }
  }
}
