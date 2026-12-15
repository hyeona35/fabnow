"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IconSearch,
  IconGrid,
  IconCompass,
  IconLayers,
  IconBellShield,
  IconChart,
  IconMoon,
  IconSun,
  IconXMark,
  IconExternalLink,
} from "./icons";
import { triggerHaptic } from "@/lib/haptics";
import {
  BOTTLENECK_STAGES,
  DEMAND_CUSTOMERS,
  FAB_SHIPMENTS,
  formatSignedPercent,
} from "@/lib/data/fabnow";
import { ModalShell, type ModalShellHandle } from "./ModalShell";

export interface CommandMenuItem {
  id: string;
  title: string;
  subtitle?: string;
  category:
    | "섹션 바로가기"
    | "파운드리·메모리 엔티티"
    | "AI 랩·네오클라우드 엔티티"
    | "병목 공정"
    | "테마 및 설정";
  icon: React.ReactNode;
  isEntityRoute?: boolean;
  onSelect: () => void;
  keywords?: string[];
}

export interface CommandMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSection: (sectionId: string) => void;
  theme: "light" | "dark";
  onToggleTheme: (isDark: boolean) => void;
}

export function CommandMenu({
  isOpen,
  onClose,
  onSelectSection,
  theme,
  onToggleTheme,
}: CommandMenuProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  const listboxId = useId();
  const optionIdPrefix = useId();

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
    }
  }

  const modalRef = useRef<ModalShellHandle | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const closeMenu = useCallback((restoreFocus = true) => {
    void modalRef.current?.close({ restoreFocus });
  }, []);

  const handleSelectItem = useCallback((item: CommandMenuItem) => {
    triggerHaptic("selection");
    void modalRef.current?.close({
      restoreFocus: !item.isEntityRoute,
      immediate: true,
    });
    queueMicrotask(() => {
      item.onSelect();
    });
  }, []);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setSelectedIndex(0);
  };

  const sectionItems: CommandMenuItem[] = [
    {
      id: "sec-overview",
      title: "통합 수급 현황 (Supply-Demand Matrix)",
      subtitle: "전체 팹 출하 vs AI 컴퓨팅 수요 갭 요약",
      category: "섹션 바로가기",
      icon: <IconGrid className="w-4 h-4" />,
      onSelect: () => onSelectSection("overview"),
      keywords: ["overview", "matrix", "통합", "수급", "현황", "메인"],
    },
    {
      id: "sec-fabs",
      title: "파운드리·메모리 출하 (10개 핵심 라인)",
      subtitle: "TSMC · SK hynix · 삼성전자 DS · Micron · Intel Foundry",
      category: "섹션 바로가기",
      icon: <IconLayers className="w-4 h-4" />,
      onSelect: () => onSelectSection("fabs"),
      keywords: ["fabs", "foundry", "memory", "hbm", "파운드리", "메모리", "출하"],
    },
    {
      id: "sec-labs",
      title: "프론티어 랩 수요 (5대 AI 랩)",
      subtitle: "OpenAI · Anthropic · Google DeepMind · xAI · Meta AI",
      category: "섹션 바로가기",
      icon: <IconCompass className="w-4 h-4" />,
      onSelect: () => onSelectSection("labs"),
      keywords: ["labs", "frontier", "openai", "anthropic", "deepmind", "프론티어", "랩"],
    },
    {
      id: "sec-neoclouds",
      title: "네오클라우드 수요 (5대 GPU 클라우드)",
      subtitle: "CoreWeave · Nebius · Lambda · Crusoe · TensorWave",
      category: "섹션 바로가기",
      icon: <IconChart className="w-4 h-4" />,
      onSelect: () => onSelectSection("neoclouds"),
      keywords: ["neocloud", "gpu", "cloud", "coreweave", "nebius", "네오클라우드"],
    },
    {
      id: "sec-bottlenecks",
      title: "병목·리드타임 (6대 병목 공정)",
      subtitle: "CoWoS-L · HBM3E 12-Hi · HBM4 Base Die · EUV · 기판 · 랙 전력",
      category: "섹션 바로가기",
      icon: <IconBellShield className="w-4 h-4" />,
      onSelect: () => onSelectSection("bottlenecks"),
      keywords: ["bottleneck", "leadtime", "cowos", "euv", "병목", "리드타임"],
    },
  ];

  const fabItems: CommandMenuItem[] = FAB_SHIPMENTS.map((fab) => ({
    id: `entity-${fab.slug}`,
    title: `${fab.company} · ${fab.nodeOrProduct}`,
    subtitle: `${fab.monthlyOutputValue} ${fab.unitLabel} · 가동률 ${fab.utilizationPct}% · MoM ${formatSignedPercent(fab.momDeltaPct)}`,
    category: "파운드리·메모리 엔티티",
    icon: <IconLayers className="w-4 h-4" />,
    isEntityRoute: true,
    onSelect: () => router.push(`/preview/${fab.slug}`),
    keywords: [
      fab.slug,
      fab.company,
      fab.companyKo,
      fab.nodeOrProduct,
      fab.lineName,
      fab.category,
      ...fab.keyCustomers,
    ],
  }));

  const customerItems: CommandMenuItem[] = DEMAND_CUSTOMERS.map((cust) => ({
    id: `entity-${cust.slug}`,
    title: `${cust.name} (${cust.nameKo})`,
    subtitle: `${cust.monthlyGpuEquivalentK}k GPUeq/mo · 수급 갭 ${formatSignedPercent(cust.supplyGapPct)} · 백로그 ${cust.backlogMonths}개월`,
    category: "AI 랩·네오클라우드 엔티티",
    icon:
      cust.segment === "frontier-lab" ? (
        <IconCompass className="w-4 h-4" />
      ) : (
        <IconChart className="w-4 h-4" />
      ),
    isEntityRoute: true,
    onSelect: () => router.push(`/preview/${cust.slug}`),
    keywords: [
      cust.slug,
      cust.name,
      cust.nameKo,
      cust.segment,
      cust.focusCompute,
      ...cust.preferredNodes,
      ...cust.primarySuppliers,
    ],
  }));

  const bottleneckItems: CommandMenuItem[] = BOTTLENECK_STAGES.map((bn) => ({
    id: `entity-${bn.slug}`,
    title: `${bn.stageName} (${bn.stageNameKo})`,
    subtitle: `포화도 ${bn.saturationPct}% · 리드타임 ${bn.leadTimeWeeks}주 · 압력 ${formatSignedPercent(bn.momPressureDeltaPct)}`,
    category: "병목 공정",
    icon: <IconBellShield className="w-4 h-4" />,
    isEntityRoute: true,
    onSelect: () => router.push(`/preview/${bn.slug}`),
    keywords: [
      bn.slug,
      bn.stageName,
      bn.stageNameKo,
      bn.domain,
      ...bn.primarySuppliers,
      ...bn.primaryDrivers,
    ],
  }));

  const themeItem: CommandMenuItem = {
    id: "theme-toggle",
    title: theme === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환",
    subtitle: "Warm Ivory Silk / Deep Plum Indigo 테마 변경",
    category: "테마 및 설정",
    icon:
      theme === "dark" ? (
        <IconSun className="w-4 h-4" />
      ) : (
        <IconMoon className="w-4 h-4" />
      ),
    onSelect: () => onToggleTheme(theme !== "dark"),
    keywords: ["theme", "dark", "light", "테마", "다크", "라이트", "모드"],
  };

  const items: CommandMenuItem[] = [
    ...sectionItems,
    ...fabItems,
    ...customerItems,
    ...bottleneckItems,
    themeItem,
  ];

  const filtered = items.filter((item) => {
    if (!query.trim()) return true;
    const lower = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(lower) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(lower)) ||
      item.category.toLowerCase().includes(lower) ||
      item.keywords?.some((k) => k.toLowerCase().includes(lower))
    );
  });

  const activeIndex =
    filtered.length > 0 ? Math.min(selectedIndex, filtered.length - 1) : 0;
  const activeOptionId =
    filtered.length > 0
      ? `${optionIdPrefix}-item-${filtered[activeIndex].id}`
      : undefined;

  useEffect(() => {
    if (!isOpen) return;
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(
        (prev) =>
          (prev - 1 + Math.max(1, filtered.length)) %
          Math.max(1, filtered.length)
      );
    } else if (e.key === "Enter") {
      if (e.target instanceof HTMLButtonElement) {
        return;
      }
      e.preventDefault();
      const current = filtered[activeIndex];
      if (current) {
        handleSelectItem(current);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    }
  };

  return (
    <ModalShell
      ref={modalRef}
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="fabnow 빠른 이동 커맨드 메뉴"
      initialFocusRef={inputRef}
      dialogClassName="pst-sheet-command select-none"
      panelClassName="liquid-glass-elevated border border-[var(--border-control)] shadow-2xl sm:max-w-xl"
      panelProps={{
        onKeyDown: handleKeyDown,
      }}
    >
      {/* Search Input Bar (WAI-ARIA Combobox) */}
      <div
        className="pst-sheet-header flex items-center gap-3 px-4 sm:px-5 py-3 border-b"
        style={{ borderColor: "var(--separator)" }}
      >
        <span
          className="shrink-0 flex items-center justify-center"
          style={{ color: "var(--label-secondary)" }}
          aria-hidden="true"
        >
          <IconSearch className="w-5 h-5" />
        </span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="fabnow 섹션 및 엔티티 빠른 검색"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="TSMC, SK hynix, OpenAI, CoreWeave, CoWoS-L, HBM4 검색… (ESC 닫기)"
          className="w-full min-h-[44px] bg-transparent border-0 outline-none p-0 text-sm font-semibold text-base-content placeholder:text-[var(--label-tertiary)] focus:ring-0"
        />
        <button
          type="button"
          onClick={() => closeMenu(true)}
          aria-label="커맨드 메뉴 닫기"
          className="pst-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base-content/75 transition-colors hover:bg-base-content/5 hover:text-base-content cursor-pointer"
        >
          <IconXMark className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Command Menu Results List with overscroll-contain */}
      <div
        data-sheet-body=""
        className="pst-sheet-body p-2.5 sm:max-h-96"
      >
        <div
          id={listboxId}
          role="listbox"
          aria-label="fabnow 빠른 이동 검색 결과"
          className="space-y-1"
        >
          {filtered.map((item, idx) => {
            const isSelected = idx === activeIndex;
            const optionId = `${optionIdPrefix}-item-${item.id}`;
            return (
              <button
                key={item.id}
                id={optionId}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isSelected}
                onClick={() => handleSelectItem(item)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`w-full min-h-[44px] pst-press flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-start transition-all duration-150 cursor-pointer ${
                  isSelected
                    ? "bg-primary/14 text-accent-primary ring-1 ring-primary/40"
                    : "text-base-content hover:bg-base-content/6"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  <span className="flex flex-col min-w-0">
                    <span className="text-xs font-bold truncate">
                      {item.title}
                    </span>
                    {item.subtitle && (
                      <span
                        className="text-[11px] font-medium truncate tabular-nums"
                        style={{ color: "var(--label-secondary)" }}
                      >
                        {item.subtitle}
                      </span>
                    )}
                  </span>
                </span>
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold shrink-0 ps-2"
                  style={{
                    color: isSelected
                      ? "var(--accent-primary-text)"
                      : "var(--label-secondary)",
                  }}
                >
                  <span>{item.category}</span>
                  {item.isEntityRoute && (
                    <IconExternalLink
                      className="w-3 h-3 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <p
            role="status"
            className="py-10 text-center text-xs font-medium"
            style={{ color: "var(--label-secondary)" }}
          >
            검색된 섹션 또는 반도체·AI 엔티티가 없습니다
          </p>
        )}
      </div>

      <div
        className="pst-sheet-footer px-4 sm:px-5 pt-2.5 border-t flex items-center justify-between text-[11px] font-medium"
        style={{
          borderColor: "var(--separator)",
          color: "var(--label-secondary)",
        }}
      >
        <span>↑↓ 탐색 · Enter 선택 (엔티티 클릭 시 상세 모달 열림)</span>
        <span>ESC 닫기</span>
      </div>
    </ModalShell>
  );
}
