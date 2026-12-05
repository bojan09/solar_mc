import { html } from '../html.js';
import { icon } from '../icons.js';
import { showBanner, statusOf } from '../../domain/onboarding.js';

// A single quiet line above the first screen until onboarding is completed or dismissed.
export function onboardingBanner(app) {
  if (!app.user || !showBanner(app.repo, app.user)) return '';
  const { t } = app;
  const s = statusOf(app.repo, app.user);
  return html`<div class="onb-banner" role="region" aria-label="${t('onb.title')}">${icon('graduation-cap', 18)}<span>${s.state === 'in_progress' ? t('onb.bannerProgress', { done: s.done, total: s.total }) : t('onb.banner')}</span>
    <a class="btn btn-sm btn-primary" href="#/onboarding">${t('onb.bannerOpen')}</a><button class="btn btn-sm btn-ghost" type="button" data-action="onbDismiss">${t('onb.bannerDismiss')}</button></div>`;
}
