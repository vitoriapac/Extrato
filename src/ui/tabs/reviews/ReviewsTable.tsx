import type { JSX } from 'preact';
import { Icon } from '../../primitives/icon.js';
import { createProgressiveList } from '../../progressive-list.js';

export interface ReviewItem {
  id: string;
  date?: string;
  subjectId?: string | null;
  topicId?: string | null;
  topicRef?: string | null;
  status: string;
  tipo?: string | null;
  completedAt?: string | null;
  difficulty?: string | null;
  unsaved?: boolean;
}

export interface ReviewsTableProps {
  groups: {
    overdue: ReviewItem[];
    today: ReviewItem[];
    upcoming: ReviewItem[];
    completed: ReviewItem[];
  };
  totalCount: number;
  editingId?: string | null;
  completedExpanded?: boolean;
  todayPage?: number;
  overduePage?: number;
  upcomingPage?: number;
  completedPage?: number;
  renderReadRow: (item: ReviewItem) => string;
  renderEditRow: (item: ReviewItem) => string;
  renderGroupHeader: (opts: {
    title: string;
    count: number;
    tone: string;
    expanded?: boolean;
    toggleAction?: string;
  }) => string;
  renderFooter?: (opts: any) => string;
}

function renderHtmlTableRow(html: string, key: string): JSX.Element | null {
  const trimmed = String(html || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^<tr([^>]*)>([\s\S]*)<\/tr>$/i);
  if (!match) {
    return <tr key={key} dangerouslySetInnerHTML={{ __html: trimmed }} />;
  }
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
  let found: RegExpExecArray | null;
  while ((found = attrRe.exec(match[1] || ''))) {
    attrs[found[1]] = found[2];
  }
  return <tr key={key} {...attrs} dangerouslySetInnerHTML={{ __html: match[2] || '' }} />;
}

export function ReviewsTable({
  groups,
  totalCount,
  editingId,
  completedExpanded = false,
  todayPage = 1,
  overduePage = 1,
  upcomingPage = 1,
  completedPage = 1,
  renderReadRow,
  renderEditRow,
  renderGroupHeader,
  renderFooter,
}: ReviewsTableProps): JSX.Element {
  const today = createProgressiveList({ items: groups.today, mode: 'pages', page: todayPage });
  const overdue = createProgressiveList({
    items: groups.overdue,
    mode: 'pages',
    page: overduePage,
  });
  const upcoming = createProgressiveList({
    items: groups.upcoming,
    mode: 'pages',
    page: upcomingPage,
  });
  const completed = createProgressiveList({
    items: groups.completed,
    mode: 'pages',
    page: completedPage,
  });
  const pagesFooter = (
    key: string,
    list: ReturnType<typeof createProgressiveList>,
    label: string
  ) => ({
    total: list.totalItems,
    page: list.page,
    pageSize: list.pageSize,
    pageAction: (n: number) => `goToListPage('${key}',${n})`,
    colspan: 8,
    label,
  });
  if (totalCount === 0) {
    return (
      <tr>
        <td colSpan={8}>
          <div class="empty-state" style={{ border: 'none' }}>
            <p class="text-xs text-content-secondary max-w-md mx-auto leading-relaxed mt-1 mb-3">
              Nenhuma revisão programada. Elas entram aqui conforme você conclui tópicos na aba Hoje
              ou Disciplinas (24 h, 7 e 30 dias depois).
            </p>
            <div class="empty-state-actions">
              <button
                type="button"
                class="btn ghost small"
                data-delegated-click="gerarAgendaAutomatica()"
              >
                <Icon name="refresh" size={14} class="icon-inline" />
                Gerar a partir dos concluídos
              </button>
            </div>
          </div>
        </td>
      </tr>
    );
  }

  const renderRow = (item: ReviewItem) => {
    const html = editingId === item.id ? renderEditRow(item) : renderReadRow(item);
    return renderHtmlTableRow(html, `row-${item.id}`);
  };

  return (
    <>
      {groups.today.length > 0 && (
        <>
          {renderHtmlTableRow(
            renderGroupHeader({
              title: 'Hoje',
              count: groups.today.length,
              tone: 'today',
            }),
            'group-today'
          )}
          {today.visibleItems.map(renderRow)}
          {renderFooter &&
            renderHtmlTableRow(
              renderFooter(pagesFooter('agendaToday', today, 'revisões de hoje')),
              'footer-today'
            )}
        </>
      )}
      {groups.today.length === 0 && (
        <tr>
          <td colSpan={8} class="text-content-secondary">
            Nenhuma revisão pendente para hoje.
          </td>
        </tr>
      )}

      {groups.overdue.length > 0 && (
        <>
          {renderHtmlTableRow(
            renderGroupHeader({
              title: 'Atrasadas',
              count: groups.overdue.length,
              tone: 'overdue',
            }),
            'group-overdue'
          )}
          {overdue.visibleItems.map(renderRow)}
          {renderFooter &&
            renderHtmlTableRow(
              renderFooter(pagesFooter('agendaOverdue', overdue, 'revisões atrasadas')),
              'footer-overdue'
            )}
        </>
      )}

      {groups.upcoming.length > 0 && (
        <>
          {renderHtmlTableRow(
            renderGroupHeader({
              title: 'Próximas revisões',
              count: groups.upcoming.length,
              tone: 'upcoming',
            }),
            'group-upcoming'
          )}
          {upcoming.visibleItems.map(renderRow)}
          {renderFooter &&
            renderHtmlTableRow(
              renderFooter(pagesFooter('agendaUpcoming', upcoming, 'revisões')),
              'footer-upcoming'
            )}
        </>
      )}

      {groups.completed.length > 0 && (
        <>
          {renderHtmlTableRow(
            renderGroupHeader({
              title: 'Histórico de revisões concluídas',
              count: groups.completed.length,
              tone: 'completed',
              expanded: completedExpanded,
              toggleAction: 'toggleCompletedReviews()',
            }),
            'group-completed'
          )}
          {completedExpanded && (
            <>
              {completed.visibleItems.map(renderRow)}
              {renderFooter &&
                renderHtmlTableRow(
                  renderFooter(pagesFooter('agendaCompleted', completed, 'revisões concluídas')),
                  'footer-completed'
                )}
            </>
          )}
        </>
      )}
    </>
  );
}
