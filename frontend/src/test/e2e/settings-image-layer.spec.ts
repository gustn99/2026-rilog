import { expect, test } from '@playwright/test';

import { mockAuthenticatedAccess, MY_INFO_ROUTE } from './fixtures/authenticated-access';

for (const viewport of [
	{ width: 1440, height: 900 },
	{ width: 390, height: 844 },
]) {
	for (const image of [
		{ type: 'RILOG', label: '프로필 이미지' },
		{ type: 'COLOG', label: '팀 로고' },
		{ type: 'COLOG', label: '커버 이미지' },
	]) {
		test(`${viewport.width}px ${image.label} 삭제 버튼은 스크롤 시 설정 헤더 뒤에 가려지고 다시 내려오면 삭제된다`, async ({
			page,
		}) => {
			await page.setViewportSize(viewport);
			await page.route('**/v1/**', (route) => route.abort());
			await mockAuthenticatedAccess(page);
			await page.route(MY_INFO_ROUTE, (route) =>
				route.fulfill({
					json: {
						status: 200,
						message: 'OK',
						data: { id: 1, slug: 'e2e_user', nickname: 'E2E 사용자', profileImageUrl: null },
					},
				}),
			);
			await page.route('**/v1/blogs/e2e_user', (route) =>
				route.fulfill({
					json: {
						status: 200,
						message: 'OK',
						data: {
							type: image.type,
							id: 1,
							name: 'E2E 사용자',
							slug: 'e2e_user',
							introduction: null,
							profileImageUrl: '/images/profile-placeholder.svg',
							coverImageUrl: '/images/profile-placeholder.svg',
							serviceUrl: null,
							githubUrl: null,
						},
					},
				}),
			);
			await page.route('**/v1/cologs/e2e_user/members', (route) =>
				route.fulfill({
					json: {
						status: 200,
						message: 'OK',
						data: [
							{
								id: 1,
								userId: 1,
								nickname: 'E2E 사용자',
								slug: 'e2e_user',
								profileImageUrl: null,
								permission: 'OWNER',
								blogRole: '개발',
								joinedAt: '2026-12-09',
							},
						],
					},
				}),
			);
			await page.goto('/@e2e_user/settings?tab=profile');
			const reset = page.getByRole('button', { name: `${image.label} 기본 이미지로 되돌리기` });
			await expect(reset).toBeVisible();
			// Focus also exposes the desktop hover action, without depending on pointer location.
			await reset.focus();
			await expect(reset).toBeFocused();
			const tab = page.getByRole('tab', { name: '프로필', exact: true });
			const tabBox = await tab.boundingBox();
			if (!tabBox) throw new Error('설정 탭 위치를 찾지 못했습니다.');
			await reset.evaluate(
				(button, targetY) => {
					const box = button.getBoundingClientRect();
					window.scrollBy(0, box.top + box.height / 2 - targetY);
				},
				tabBox.y + tabBox.height / 2,
			);
			await expect
				.poll(() =>
					reset.evaluate((button) => {
						const box = button.getBoundingClientRect();
						const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
						return top?.closest('header') !== null && top?.closest('header') !== undefined;
					}),
				)
				.toBe(true);
			await reset.scrollIntoViewIfNeeded();
			await page.evaluate(() => window.scrollTo(0, 0));
			await reset.click();
			await expect(reset).toHaveCount(0);
			await expect(page.getByRole('button', { name: '변경사항 저장', exact: true })).toBeVisible();
		});
	}
}
