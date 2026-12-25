
import ManagedImage from '@/components/common/ManagedImage';
import React from 'react';
import { createPortal } from 'react-dom';

import {
  getEnabledWeaponStats,
  getWeaponStatDisplay,
  isSpiritWeapon,
  isTranscendWeapon,
  normalizeWeaponData,
} from './weaponViewModel';
import type {
  WeaponCardRendererProps,
  WeaponImageRenderArgs,
  WeaponStatLike,
} from './types';

import { WeaponStatIcon } from './WeaponStatIcon';
import { getWeaponTheme, WeaponAura } from './WeaponAura';
import WeaponLevelSelector from './WeaponLevelSelector';

function defaultRenderImage({
  src,
  alt,
  width,
  height,
  style,
}: WeaponImageRenderArgs) {
  return (
    <ManagedImage
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      draggable={false}
      style={style}
    />
  );
}

type WeaponStatTooltipPosition = {
  left: number;
  top: number;
  arrowLeft: number;
  placement: 'top' | 'bottom';
};

type WeaponStatTooltipStyle =
  React.CSSProperties & {
    '--weapon-tooltip-arrow-left': string;
    '--weapon-tooltip-accent': string;
  };

function WeaponStatRow({
  stat,
  selectedLevelIndex,
  tooltipAccent,
  onClick,
}: {
  stat: WeaponStatLike;
  selectedLevelIndex:
    number | null;
  tooltipAccent: string;
  onClick?: (
    stat: WeaponStatLike,
    event: React.MouseEvent,
  ) => void;
}) {
  const {
    value,
    unit,
  } = getWeaponStatDisplay(
    stat,
    selectedLevelIndex,
  );

  const label =
    String(
      stat.label ??
      '정보',
    ).trim() ||
    '정보';

  const labelRef = React.useRef<HTMLSpanElement>(null);
  const triggerRef =
    React.useRef<HTMLSpanElement | null>(
      null,
    );

  const tooltipRef =
    React.useRef<HTMLDivElement | null>(
      null,
    );

  const [labelClipped, setLabelClipped] = React.useState(false);
  const [valueClipped, setValueClipped] = React.useState(false);
  const isOverflowing = labelClipped || valueClipped;

  const [
    open,
    setOpen,
  ] = React.useState(false);

  const [
    measured,
    setMeasured,
  ] = React.useState(false);

  const [
    position,
    setPosition,
  ] =
    React.useState<WeaponStatTooltipPosition>({
      left: 0,
      top: 0,
      arrowLeft: 24,
      placement: 'top',
    });

  const fullValue = [
    value || '-',
    unit,
  ]
    .filter(Boolean)
    .join(' ');

  const measureOverflow =
    React.useCallback(() => {
      const element =
        triggerRef.current;

      const caption = labelRef.current;
      if (!element || !caption) return;

      const longLabel = caption.scrollWidth > caption.clientWidth;
      const longValue = element.scrollWidth > element.clientWidth;
      setLabelClipped(longLabel);
      setValueClipped(longValue);

      if (!longLabel && !longValue) {
        setOpen(false);
      }
    }, []);

  React.useLayoutEffect(() => {
    measureOverflow();

    const element =
      triggerRef.current;

    if (!element) return;

    const observer =
      typeof ResizeObserver !==
      'undefined'
        ? new ResizeObserver(
            measureOverflow,
          )
        : null;

    observer?.observe(element);
    if (labelRef.current) observer?.observe(labelRef.current);

    window.addEventListener(
      'resize',
      measureOverflow,
    );

    void document.fonts?.ready
      ?.then(measureOverflow)
      .catch(() => undefined);

    return () => {
      observer?.disconnect();

      window.removeEventListener(
        'resize',
        measureOverflow,
      );
    };
  }, [
    fullValue,
    label,
    measureOverflow,
  ]);

  const updateTooltipPosition =
    React.useCallback(() => {
      if (
        typeof window ===
        'undefined'
      ) {
        return;
      }

      if (
        !triggerRef.current ||
        !tooltipRef.current
      ) {
        return;
      }

      const anchor = valueClipped ? triggerRef.current : labelRef.current;
      if (!anchor) return;
      const triggerRect = anchor.getBoundingClientRect();

      const tooltipRect =
        tooltipRef.current
          .getBoundingClientRect();

      const sidePadding = 12;
      const gap = 10;

      let left =
        triggerRect.right -
        tooltipRect.width;

      left = Math.max(
        sidePadding,
        Math.min(
          left,
          window.innerWidth -
            sidePadding -
            tooltipRect.width,
        ),
      );

      let placement:
        | 'top'
        | 'bottom' =
        'top';

      let top =
        triggerRect.top -
        gap -
        tooltipRect.height;

      if (top < sidePadding) {
        placement = 'bottom';
        top =
          triggerRect.bottom +
          gap;
      }

      const triggerCenter =
        triggerRect.left +
        triggerRect.width / 2;

      const arrowLeft =
        Math.max(
          18,
          Math.min(
            triggerCenter - left,
            tooltipRect.width - 18,
          ),
        );

      setPosition({
        left,
        top,
        arrowLeft,
        placement,
      });

      setMeasured(true);
    }, [valueClipped]);

  React.useLayoutEffect(() => {
    if (
      !open ||
      !isOverflowing
    ) {
      return;
    }

    let animationFrame = 0;

    const schedule = () => {
      cancelAnimationFrame(
        animationFrame,
      );

      animationFrame =
        requestAnimationFrame(
          updateTooltipPosition,
        );
    };

    const row = triggerRef.current?.closest('button');
    const dismissOutside = (event: PointerEvent) => {
      if (!row?.contains(event.target as Node)) setOpen(false);
    };
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    schedule();
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('keydown', dismissEscape);
    window.addEventListener(
      'resize',
      schedule,
    );

    window.addEventListener(
      'scroll',
      schedule,
      true,
    );

    return () => {
      cancelAnimationFrame(
        animationFrame,
      );

      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('keydown', dismissEscape);
      window.removeEventListener(
        'resize',
        schedule,
      );

      window.removeEventListener(
        'scroll',
        schedule,
        true,
      );
    };
  }, [
    open,
    isOverflowing,
    updateTooltipPosition,
  ]);

  const tooltipStyle:
    WeaponStatTooltipStyle = {
      left: position.left,
      top: position.top,
      '--weapon-tooltip-arrow-left':
        `${position.arrowLeft}px`,
      '--weapon-tooltip-accent':
        tooltipAccent,
    };

  const tooltip =
    open &&
    isOverflowing
      ? createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            aria-hidden={
              !measured
            }
            data-visible={
              measured
                ? 'true'
                : 'false'
            }
            data-placement={
              position.placement
            }
            className="weapon-stat-tooltip"
            style={tooltipStyle}
          >
            <span className="weapon-stat-tooltip__label">
              {label}
            </span>

            <strong className="weapon-stat-tooltip__value">
              {fullValue}
            </strong>

            <span
              className="weapon-stat-tooltip__arrow"
              aria-hidden
            />
          </div>,
          document.body,
        )
      : null;

  function showTooltip() {
    if (!isOverflowing || open) return;
    setMeasured(false);
    setOpen(true);
  }

  return (
    <button
      data-wiki-part="weapon-stat-row"
      type="button"
      className={onClick ? 'weapon-card__stat-row weapon-card__stat-row--editable' : 'weapon-card__stat-row'}
      title={onClick && !isOverflowing ? '클릭해서 강화별 상세 정보 보기/편집' : undefined}
      tabIndex={onClick || isOverflowing ? 0 : -1}
      onPointerEnter={event => {
        if (event.pointerType !== 'touch') showTooltip();
      }}
      onPointerLeave={event => {
        if (event.pointerType !== 'touch') setOpen(false);
      }}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) showTooltip();
      }}
      onBlur={() => setOpen(false)}
      onClick={event => {
        if (!onClick) {
          if (open && 'pointerType' in event.nativeEvent && event.nativeEvent.pointerType === 'touch') {
            setOpen(false);
          } else {
            showTooltip();
          }
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        onClick(stat, event);
      }}
    >
      <span className="weapon-card__stat-label">
        <WeaponStatIcon label={label} />
        <span ref={labelRef} data-truncated={labelClipped}>{label}</span>
      </span>
      <span className="weapon-card__stat-value-wrap">
        <span
          ref={triggerRef}
          data-truncated={valueClipped}
          className="weapon-card__stat-value"
        >
          {value || '-'}{unit && <small> {unit}</small>}
        </span>
      </span>
      {tooltip}
    </button>
  );
}

export default function WeaponCardRenderer({
  mode,
  weapon,
  meta,
  stats,
  imageSrc,
  videoSrc,
  supportsVideo = true,
  isDarkMode = false,
  isMobile = false,
  selectedLevelIndex = null,
  levelLabels = [],
  onLevelChange,
  onTypeClick,
  onNameClick,
  onImageClick,
  onStatClick,
  onVideoClick,
  onVideoSettingClick,
  onStatSettingClick,
  onContextMenu,
  renderImage =
    defaultRenderImage,
  renderExtraControls,
  children,
}: WeaponCardRendererProps) {
  const normalized =
    normalizeWeaponData(
      weapon,
    );

  const weaponType =
    normalized.weaponType;

  const visualTheme =
    getWeaponTheme(weaponType);

  const isSpirit =
    isSpiritWeapon(
      weaponType,
    );

  const isTranscend =
    isTranscendWeapon(
      weaponType,
      meta,
    );

  const enabledStats =
    getEnabledWeaponStats(
      stats,
    );

  const label =
    meta.label ||
    weaponType ||
    'WEAPON';

  const name =
    normalized.name ||
    '새 무기 이름';

  const safeImageSrc =
    String(
      imageSrc ??
      normalized.imageUrl ??
      '',
    ).trim();

  const safeVideoSrc =
    String(
      videoSrc ??
      normalized.videoUrl ??
      '',
    ).trim();

  const canEdit =
    mode === 'edit';

  return (
    <>
      <div
        data-wiki-card-wrap={
          mode === 'read'
            ? 'weapon-read'
            : 'weapon-edit'
        }
        data-weapon-type={
          weaponType
        }
        data-weapon-theme={
          visualTheme.key
        }
        data-weapon-spirit={
          isSpirit
            ? 'true'
            : 'false'
        }
        data-weapon-transcend={
          isTranscend
            ? 'true'
            : 'false'
        }
        data-weapon-mobile={
          isMobile
            ? 'true'
            : 'false'
        }
        data-weapon-dark={
          isDarkMode
            ? 'true'
            : 'false'
        }
        className={[
          'weapon-card-wrap',
          `weapon-card-wrap--${mode}`,
          isSpirit
            ? 'weapon-card-wrap--spirit'
            : '',
          isTranscend
            ? 'weapon-card-wrap--transcend'
            : '',
        ]
          .filter(Boolean)
          .join(' ')}
        contentEditable={false}
        suppressContentEditableWarning
        onContextMenu={
          onContextMenu
        }
        style={visualTheme.style}
      >
        <div className="weapon-card-frame">
          <div
            data-wiki-card={
              mode === 'read'
                ? 'weapon-read'
                : 'weapon-edit'
            }
            className={[
              'weapon-card',
              `weapon-card--${mode}`,
            ].join(' ')}
          >
            <div className="weapon-card__content">
              {renderExtraControls?.()}

              <button
                data-wiki-part="weapon-type-bar"
                type="button"
                className={[
                  'weapon-card__type-bar',
                  onTypeClick
                    ? 'weapon-card__type-bar--editable'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={
                  onTypeClick
                    ? (event) => {
                        event.preventDefault();
                        event.stopPropagation();

                        onTypeClick(
                          event,
                        );
                      }
                    : undefined
                }
              >
                <span>
                  {label}
                </span>
              </button>

              <div
                data-wiki-part="weapon-name"
                className={[
                  'weapon-card__name',
                  onNameClick
                    ? 'weapon-card__name--editable'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={
                  onNameClick
                    ? (event) => {
                        event.preventDefault();
                        event.stopPropagation();

                        onNameClick(
                          event,
                        );
                      }
                    : undefined
                }
              >
                {name}
              </div>

              <div
                data-wiki-part="weapon-image"
                className={[
                  'weapon-card__image',
                  onImageClick
                    ? 'weapon-card__image--editable'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={
                  onImageClick
                    ? (event) => {
                        event.preventDefault();
                        event.stopPropagation();

                        onImageClick(
                          event,
                        );
                      }
                    : undefined
                }
              >
                <WeaponAura theme={visualTheme.key} />
                {safeImageSrc ? (
                  renderImage({
                    src:
                      safeImageSrc,
                    alt: name,
                    width: 108,
                    height: 108,
                    style: {
                      maxWidth: '80%',
                      maxHeight: '80%',
                      objectFit:
                        'contain',
                      display:
                        'block',
                    },
                  })
                ) : (
                  <span className="weapon-card__image-empty">
                    이미지 없음
                  </span>
                )}
              </div>

              <div
                data-wiki-part="weapon-stats"
                className="weapon-card__stats"
              >
                {enabledStats.length ===
                0 ? (
                  <div className="weapon-card__stats-empty">
                    표시할 정보가
                    없습니다.
                    {canEdit
                      ? ' 정보 설정 버튼으로 추가하세요.'
                      : ''}
                  </div>
                ) : null}

                {enabledStats.map(
                  (stat) => (
                    <WeaponStatRow
                      key={
                        stat.key ||
                        stat.label
                      }
                      stat={stat}
                      selectedLevelIndex={
                        selectedLevelIndex
                      }
                      tooltipAccent={
                        meta.headerBg ||
                        visualTheme.tone
                      }
                      onClick={
                        onStatClick
                      }
                    />
                  ),
                )}
              </div>

              {supportsVideo ? (
                <div
                  data-wiki-part="weapon-video-actions"
                  className="weapon-card__video-actions"
                >
                  <button
                    data-wiki-part="weapon-video-button"
                    type="button"
                    className="weapon-card__video-button"
                    disabled={
                      !safeVideoSrc
                    }
                    onClick={
                      safeVideoSrc &&
                      onVideoClick
                        ? (event) => {
                            event.preventDefault();
                            event.stopPropagation();

                            onVideoClick(
                              event,
                            );
                          }
                        : undefined
                    }
                  >
                    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" fill="currentColor">
                      <path d="M5 2.8c0-.6.7-1 1.3-.6l9 6.1a.8.8 0 010 1.4l-9 6.1c-.6.4-1.3 0-1.3-.6z" />
                    </svg>
                    스킬 사용 영상
                  </button>

                  {canEdit &&
                  onVideoSettingClick ? (
                    <button
                      type="button"
                      className="weapon-card__secondary-button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();

                        onVideoSettingClick(
                          event,
                        );
                      }}
                    >
                      영상 설정
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {(levelLabels.length > 1 || (canEdit && onStatSettingClick)) && (
          <div className="weapon-card__controls">
            {levelLabels.length > 1 && (
              <WeaponLevelSelector
                name={name}
                levelLabels={levelLabels}
                selectedIndex={selectedLevelIndex}
                onChange={onLevelChange}
                spiritLayout={isSpirit}
              />
            )}
            {canEdit && onStatSettingClick && (
              <button type="button" className="weapon-card__settings-button"
                title="표시할 정보 선택"
                onClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  onStatSettingClick(event);
                }}>
                정보 설정
              </button>
            )}
          </div>
        )}
      </div>

      {children}
    </>
  );
}
