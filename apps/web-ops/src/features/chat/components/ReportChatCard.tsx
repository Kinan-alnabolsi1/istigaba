import { LoadingSkeleton, Alert, Button, Card, CardHeader, CardTitle } from '@istigaba/web-ui';
import { MessageSquare, RefreshCw, Send, ShieldCheck, LockKeyhole } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '../../auth';
import { useChatThread } from '../hooks/useChatThread';
import { useSendChatMessage } from '../hooks/useSendChatMessage';
import type { ChatMessage } from '../api/chat.api';

interface Props {
  reportId: string;
  anonymous: boolean;
  closed: boolean;
}

export function ReportChatCard(props: Props) {
  const { data: user } = useCurrentUser();
  if (user?.role !== 'Dispatcher' || !user.is_active || !user.permissions.includes('chat.use'))
    return null;
  return <AuthorizedThread key={user.id + props.reportId} {...props} userId={user.id} />;
}

function AuthorizedThread(props: Props & { userId: string }) {
  const { t } = useTranslation();
  const [revoked, revoke] = useState(false);
  if (revoked)
    return (
      <Alert tone="danger" role="alert">
        {t('web:ops.chat.denied')}
      </Alert>
    );
  return <ThreadCard {...props} revoke={revoke} />;
}

function ThreadCard({
  reportId,
  userId,
  anonymous,
  closed,
  revoke,
}: Props & { userId: string; revoke: (value: boolean) => void }) {
  const { t } = useTranslation();
  const heading = useId();
  const thread = useChatThread(reportId, userId);
  const sender = useSendChatMessage(reportId, thread);
  const { query, older, refresh } = thread;
  const history = query.data;
  const forbidden = thread.forbidden || sender.denied;
  // Unmount the query observer and leave the private channel on any denial.
  useEffect(() => {
    if (forbidden) revoke(true);
  }, [forbidden, revoke]);
  if (forbidden) return null;
  const readOnly = closed || sender.status === 409;
  const count = Array.from(sender.text.trim()).length;
  return (
    <Card aria-labelledby={heading} className="min-w-0">
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle id={heading} className="flex items-center gap-2">
          <MessageSquare className="size-5 text-primary" aria-hidden />
          {t('web:ops.chat.title')}
        </CardTitle>

        <Button
          variant="ghost"
          size="icon"
          aria-label={t('web:ops.chat.refresh')}
          disabled={query.isFetching}
          onClick={() => void refresh()}
        >
          <RefreshCw className={query.isFetching ? 'size-4 animate-spin' : 'size-4'} aria-hidden />
        </Button>
      </CardHeader>
      {anonymous && (
        <p className="flex gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0 mt-0.5" aria-hidden />
          {t('web:ops.chat.anonymous')}
        </p>
      )}
      {query.isPending && (
        <LoadingSkeleton label={t('web:ops.chat.loading')} layout="list" rows={2} />
      )}
      {(query.isError || older.isError) && (
        <Alert tone="danger" role="alert">
          {t('web:ops.chat.failed')}
        </Alert>
      )}
      {history && (
        <>
          {history.oldestPage > 1 && (
            <Button
              variant="outline"
              size="sm"
              className="self-center"
              disabled={older.isPending}
              onClick={() => older.mutate(history.oldestPage - 1)}
            >
              {t('web:ops.chat.older')}
            </Button>
          )}
          {history.messages.length ? (
            <Messages messages={history.messages} anonymous={anonymous} />
          ) : (
            <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              {t('web:ops.chat.empty')}
            </p>
          )}
        </>
      )}
      {readOnly ? (
        <p role="status" className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm">
          <LockKeyhole className="size-4" aria-hidden />
          {t('errors:report_closed')}
        </p>
      ) : (
        history && (
          <form
            className="flex flex-col gap-2 border-t border-border pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              sender.send();
            }}
          >
            <textarea
              aria-label={t('web:ops.chat.label')}
              placeholder={t('web:ops.chat.placeholder')}
              rows={2}
              dir="auto"
              value={sender.text}
              className="w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
              onChange={(event) => sender.setText(event.target.value)}
              disabled={sender.pending}
              aria-invalid={count > 4000}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground" role="status">
                {count > 3800 ? (
                  <bdi>{count} / 4000</bdi>
                ) : sender.success && !sender.text ? (
                  t('web:ops.chat.sent')
                ) : null}
              </span>
              <Button type="submit" disabled={!sender.canSend}>
                <Send aria-hidden className="size-4 rtl:-scale-x-100" />
                {t(sender.pending ? 'web:ops.chat.sending' : 'web:ops.chat.send')}
              </Button>
            </div>
            {(sender.failed || count > 4000) && (
              <Alert role="alert" tone="danger">
                {count > 4000 || sender.status === 422
                  ? t('web:ops.chat.invalid')
                  : sender.status === 429
                    ? sender.seconds
                      ? t('web:ops.chat.retry', { seconds: sender.seconds })
                      : t('errors:rate_limited')
                    : t('web:ops.chat.unknown')}
              </Alert>
            )}
          </form>
        )
      )}
    </Card>
  );
}

function Messages({ messages, anonymous }: { messages: ChatMessage[]; anonymous: boolean }) {
  const { t, i18n } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  const position = useRef({ height: 0, first: 0, atEnd: true });
  const [unseen, setUnseen] = useState(false);
  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;
    const previous = position.current;
    const first = messages[0]?.id ?? 0;
    if (previous.first && first < previous.first)
      node.scrollTop += node.scrollHeight - previous.height;
    else if (previous.atEnd) node.scrollTop = node.scrollHeight;
    else if (node.scrollHeight > previous.height) setUnseen(true);
    position.current = { first, height: node.scrollHeight, atEnd: previous.atEnd };
  }, [messages]);
  const format = new Intl.DateTimeFormat(i18n.language, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <>
      <div
        role="log"
        aria-label={t('web:ops.chat.title')}
        tabIndex={0}
        ref={list}
        className="flex max-h-96 flex-col gap-3 overscroll-contain overflow-y-auto [overflow-anchor:none] pe-1 focus-visible:outline-2 focus-visible:outline-ring"
        onScroll={({ currentTarget: node }) => {
          const end = node.scrollHeight - node.scrollTop - node.clientHeight < 32;
          position.current.atEnd = end;
          if (end) setUnseen(false);
        }}
      >
        {messages.map((row) => {
          const citizen = row.sender.role === 'citizen';
          return (
            <div
              key={row.id}
              className={
                citizen
                  ? 'max-w-[88%] self-start rounded-xl bg-muted p-3'
                  : 'max-w-[88%] self-end rounded-xl bg-primary p-3 text-primary-foreground'
              }
            >
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
                <bdi className="font-semibold [overflow-wrap:anywhere]">
                  {citizen && anonymous ? t('reports:anonymousReporter') : row.sender.display_name}
                </bdi>
                <time dateTime={row.sent_at}>{format.format(new Date(row.sent_at))}</time>
              </div>
              <p
                dir="auto"
                className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]"
              >
                {row.message}
              </p>
            </div>
          );
        })}
      </div>
      {unseen && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (list.current) list.current.scrollTop = list.current.scrollHeight;
            setUnseen(false);
          }}
        >
          {t('web:ops.chat.more')}
        </Button>
      )}
    </>
  );
}
