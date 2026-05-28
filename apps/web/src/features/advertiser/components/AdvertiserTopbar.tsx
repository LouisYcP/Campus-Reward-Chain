import { useState } from "react";

import type { AdvertiserActivityItem, AdvertiserNavKey } from "../model/dashboard";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserTopbarProps = {
  activeTab: AdvertiserNavKey;
  searchQuery: string;
  activities: AdvertiserActivityItem[];
  onSearchQueryChange: (nextQuery: string) => void;
};

const pageTitles: Record<AdvertiserNavKey, string> = {
  overview: "Overview",
  managing: "Managing",
  analytics: "Analytics",
  deposit: "Deposit",
  settings: "Settings"
};

export function AdvertiserTopbar({ activeTab, searchQuery, activities, onSearchQueryChange }: AdvertiserTopbarProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readActivityIds, setReadActivityIds] = useState<Set<string>>(() => new Set());
  const unreadCount = activities.filter((activity) => !readActivityIds.has(activity.id)).length;

  function markAllNotificationsRead() {
    setReadActivityIds(new Set(activities.map((activity) => activity.id)));
  }

  return (
    <header className="advdash-topbar">
      <div>
        <h1>{pageTitles[activeTab]}</h1>
      </div>

      <div className="advdash-topbar-actions">
        <div className="advdash-search-shell">
          <Icon name="search" />
          <input
            type="text"
            value={searchQuery}
            placeholder="캠페인, 예치, 활동 검색"
            aria-label="광고주 워크스페이스 검색"
            onChange={(event) => onSearchQueryChange(event.target.value)}
          />
        </div>
        <div className="advdash-notification-shell">
          <button
            className="advdash-icon-button"
            type="button"
            aria-label="알림"
            aria-expanded={notificationsOpen}
            onClick={() => setNotificationsOpen((open) => !open)}
          >
            <Icon name="bell" />
            {unreadCount > 0 ? <span className="advdash-notification-dot" aria-hidden="true" /> : null}
          </button>
          {notificationsOpen ? (
            <div className="advdash-notification-popover" role="dialog" aria-label="최근 알림">
              <div className="advdash-notification-header">
                <div>
                  <strong>최근 알림</strong>
                  <span>{unreadCount > 0 ? `${unreadCount}건 미확인` : "모두 확인됨"}</span>
                </div>
                <button className="advdash-notification-read-button" type="button" onClick={markAllNotificationsRead}>
                  모두 확인
                </button>
              </div>
              <div className="advdash-notification-list">
                {activities.slice(0, 5).map((activity) => (
                  <article
                    key={activity.id}
                    className={
                      readActivityIds.has(activity.id)
                        ? "advdash-notification-item"
                        : "advdash-notification-item advdash-notification-item-unread"
                    }
                  >
                    <strong>{activity.title}</strong>
                    <p>{activity.detail}</p>
                    <small>{activity.time}</small>
                  </article>
                ))}
                {activities.length === 0 ? (
                  <div className="advdash-notification-empty">
                    <strong>새 알림이 없습니다.</strong>
                    <p>광고 생성, 예치, 검수 결과가 이곳에 쌓입니다.</p>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
