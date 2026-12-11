"use client";

import { useState } from "react";
import { BellIcon, BellOffIcon, CheckIcon, ClockIcon, SettingsIcon } from "@/components/icons";
import { LinkButton } from "@/components/ui/button";
import { Chip } from "@/components/ui/surfaces";

export default function NotificationsPage() {
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [notifications, setNotifications] = useState([
    {
      id: "1",
      title: "要記得做什麼~~",
      message: "今天的目標還沒完成喔！",
      time: "10:30",
      read: false,
    },
    {
      id: "2",
      title: "提醒時間",
      message: "是時候寫今天的日記了",
      time: "09:00",
      read: true,
    },
    {
      id: "3",
      title: "每日回顧",
      message: "別忘了回顧今天的學習",
      time: "昨天",
      read: true,
    },
  ]);

  const toggleNotification = () => {
    setNotificationsEnabled(!notificationsEnabled);
  };

  const markAsRead = (id: string) => {
    setNotifications(prev => 
      prev.map(notif => 
        notif.id === id ? { ...notif, read: true } : notif
      )
    );
  };

  const markAllAsRead = () => {
    setNotifications(prev => 
      prev.map(notif => ({ ...notif, read: true }))
    );
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div className="min-h-screen bg-[#f3f4f6]">
      <div className="max-w-3xl mx-auto p-4 md:p-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm min-h-0 p-4 md:p-6">
          <header className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-ink">通知設定</h1>
              {unreadCount > 0 && (
                <Chip tone="brand">{unreadCount} 則未讀</Chip>
              )}
            </div>
            <button
              onClick={toggleNotification}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                notificationsEnabled
                  ? "bg-brand text-on-brand hover:opacity-90"
                  : "bg-surface text-ink border border-line-strong hover:bg-surface-muted"
              }`}
            >
              {notificationsEnabled ? (
                <>
                  <BellIcon className="size-4" />
                  通知已開啟
                </>
              ) : (
                <>
                  <BellOffIcon className="size-4" />
                  通知已關閉
                </>
              )}
            </button>
          </header>

          {notificationsEnabled && (
            <div className="space-y-6">
              <section>
                <h2 className="text-lg font-semibold text-ink mb-4">最近的通知</h2>
                {notifications.length > 0 ? (
                  <div className="space-y-3">
                    {notifications.map((notification) => (
                      <div
                        key={notification.id}
                        className={`card overflow-hidden ${
                          notification.read ? "bg-surface border-line-strong" : "border-accent"
                        }`}
                      >
                        <div className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <h3 className="font-semibold text-ink">
                                  {notification.title}
                                </h3>
                                {!notification.read && (
                                  <span className="w-2 h-2 bg-brand rounded-full" />
                                )}
                              </div>
                              <p className="text-sm text-ink-muted mb-2">
                                {notification.message}
                              </p>
                              <div className="flex items-center gap-2 text-xs text-ink-subtle">
                                <ClockIcon className="size-3" />
                                {notification.time}
                              </div>
                            </div>
                            {!notification.read && (
                              <button
                                onClick={() => markAsRead(notification.id)}
                                className="flex items-center justify-center p-2 text-accent hover:bg-surface-muted rounded-lg transition-colors"
                                aria-label="標記為已讀"
                              >
                                <CheckIcon className="size-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center text-ink-muted">
                    <BellOffIcon className="size-8 mx-auto mb-3 text-ink-muted" />
                    <p>暫沒有通知</p>
                  </div>
                )}
              </section>

              {unreadCount > 0 && (
                <div className="flex justify-center">
                  <button
                    onClick={markAllAsRead}
                    className="px-4 py-2 text-sm text-accent hover:underline"
                  >
                    全部標記為已讀
                  </button>
                </div>
              )}

              <section>
                <h2 className="text-lg font-semibold text-ink mb-4">通知時間設定</h2>
                <div className="space-y-4">
                  <div className="card p-4 flex items-center justify-between">
                    <div>
                      <h3 className="font-medium text-ink">每日提醒</h3>
                      <p className="text-sm text-ink-muted">每天 09:00 通知</p>
                    </div>
                    <button className="text-accent hover:bg-surface-muted p-2 rounded-lg">
                      <SettingsIcon className="size-4" />
                    </button>
                  </div>
                  <div className="card p-4 flex items-center justify-between">
                    <div>
                      <h3 className="font-medium text-ink">目標提醒</h3>
                      <p className="text-sm text-ink-muted">半天提醒一次</p>
                    </div>
                    <button className="text-accent hover:bg-surface-muted p-2 rounded-lg">
                      <SettingsIcon className="size-4" />
                    </button>
                  </div>
                </div>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-ink mb-4">通知預覽</h2>
                <div className="bg-surface border border-line-strong rounded-xl p-4">
                  <p className="text-sm text-ink mb-2">
                    💡 當時間到時，您的手機會收到這樣的通知：
                  </p>
                  <div className="bg-paper border border-line-strong rounded-lg p-3 shadow-sm">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="w-6 h-6 bg-brand rounded-full flex items-center justify-center">
                        <BellIcon className="size-3 text-on-brand" />
                      </div>
                      <span className="font-semibold text-ink text-sm">天天 daily</span>
                    </div>
                    <p className="font-medium text-ink mb-1">要記得做什麼~~</p>
                    <p className="text-sm text-ink-muted">現在就要點擊查看今天的目標進度！</p>
                  </div>
                </div>
              </section>

              <div className="flex justify-center pt-4">
                <LinkButton href="/" className="px-6">
                  回到首頁
                </LinkButton>
              </div>
            </div>
          )}

          {!notificationsEnabled && (
            <div className="py-16 text-center">
              <BellOffIcon className="size-16 mx-auto mb-4 text-ink-muted" />
              <h2 className="text-xl font-semibold text-ink mb-2">
                通知已關閉
              </h2>
              <p className="text-ink-muted mb-6">
                開啟通知後，您會在手機上收到提醒，協助您記得完成每日目標。
              </p>
              <button
                onClick={toggleNotification}
                className="bg-brand text-on-brand py-2.5 px-4 rounded-lg text-sm font-medium hover:opacity-90"
              >
                開啟通知
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}