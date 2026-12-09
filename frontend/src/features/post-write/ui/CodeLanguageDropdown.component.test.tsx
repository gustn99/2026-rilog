import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RECENT_CODE_LANGUAGE_KEY } from '../lib/recent-code-language';

import CodeLanguageDropdownController from './CodeLanguageDropdown';

describe('코드 언어 검색', () => {
	let editorElement: HTMLDivElement;
	let languageSelect: HTMLSelectElement;
	let focusEditor: ReturnType<typeof vi.fn<() => void>>;

	beforeEach(() => {
		window.localStorage.clear();
		editorElement = document.createElement('div');
		const block = document.createElement('div');
		block.className = 'bn-block-content';
		block.dataset.contentType = 'codeBlock';
		const wrapper = document.createElement('div');
		languageSelect = document.createElement('select');
		languageSelect.append(
			new Option('Plain Text', 'text'),
			new Option('JavaScript', 'javascript'),
			new Option('TypeScript', 'typescript'),
			new Option('Shell', 'bash'),
			new Option('Python', 'python'),
		);
		wrapper.append(languageSelect);
		block.append(wrapper);
		editorElement.append(block);
		document.body.append(editorElement);
		focusEditor = vi.fn<() => void>();
		render(
			<>
				<CodeLanguageDropdownController editor={{ domElement: editorElement, focus: focusEditor }} />
				<button type="button">편집기 밖</button>
			</>,
		);
	});

	afterEach(() => {
		editorElement.remove();
		window.localStorage.clear();
	});

	it('열면 검색창에 포커스하고 이름을 대소문자와 앞뒤 공백에 관계없이 부분 검색한다', async () => {
		const user = userEvent.setup();
		await user.click(screen.getByRole('button', { name: '코드 언어: Plain Text' }));
		const search = screen.getByRole('searchbox', { name: '코드 언어 검색' });
		expect(search).toHaveFocus();
		await user.type(search, ' sCrIpT ');
		expect(
			within(screen.getByRole('listbox', { name: '코드 언어' }))
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toEqual(['JavaScript', 'TypeScript']);
		expect(languageSelect).toHaveValue('text');
	});

	it('식별자로 검색하고 검색어를 비우면 전체 목록을 복원한다', async () => {
		const user = userEvent.setup();
		await user.click(screen.getByRole('button', { name: '코드 언어: Plain Text' }));
		const search = screen.getByRole('searchbox', { name: '코드 언어 검색' });
		await user.type(search, 'BASH');
		expect(screen.getAllByRole('option')).toHaveLength(1);
		expect(screen.getByRole('option', { name: 'Shell' })).toBeInTheDocument();
		await user.clear(search);
		await user.type(search, '   ');
		expect(screen.getAllByRole('option')).toHaveLength(5);
	});

	it('결과가 없을 때 Enter를 눌러도 언어를 바꾸지 않고 Escape 뒤 재열면 검색어를 초기화한다', async () => {
		const user = userEvent.setup();
		const trigger = screen.getByRole('button', { name: '코드 언어: Plain Text' });
		await user.click(trigger);
		await user.type(screen.getByRole('searchbox', { name: '코드 언어 검색' }), '없는언어');
		expect(screen.getByRole('status')).toHaveTextContent('검색 결과가 없어요.');
		expect(screen.queryByRole('option')).not.toBeInTheDocument();
		await user.keyboard('{ArrowDown}{ArrowUp}{Enter}');
		expect(languageSelect).toHaveValue('text');
		expect(focusEditor).not.toHaveBeenCalled();
		await user.keyboard('{Escape}');
		expect(trigger).toHaveFocus();
		expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
		await user.click(trigger);
		expect(screen.getByRole('searchbox', { name: '코드 언어 검색' })).toHaveValue('');
		expect(screen.getAllByRole('option')).toHaveLength(5);
	});

	it('검색 결과를 클릭하면 선택 언어와 최근 언어를 갱신하고 편집기에 포커스를 돌려준다', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		languageSelect.addEventListener('change', onChange);
		await user.click(screen.getByRole('button', { name: '코드 언어: Plain Text' }));
		await user.type(screen.getByRole('searchbox', { name: '코드 언어 검색' }), 'type');
		await user.click(screen.getByRole('option', { name: 'TypeScript' }));
		expect(languageSelect).toHaveValue('typescript');
		expect(onChange).toHaveBeenCalledOnce();
		expect(screen.getByRole('button', { name: '코드 언어: TypeScript' })).toBeInTheDocument();
		expect(window.localStorage.getItem(RECENT_CODE_LANGUAGE_KEY)).toBe('typescript');
		expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
		await waitFor(() => expect(focusEditor).toHaveBeenCalledOnce());
	});

	it('키보드로 열어 검색한 결과 안에서 방향키와 Home·End로 이동하고 Enter로 선택한다', async () => {
		const user = userEvent.setup();
		screen.getByRole('button', { name: '코드 언어: Plain Text' }).focus();
		await user.keyboard('{ArrowDown}');
		const search = screen.getByRole('searchbox', { name: '코드 언어 검색' });
		expect(search).toHaveFocus();
		await user.type(search, 'script');
		await user.keyboard('{ArrowUp}');
		expect(screen.getByRole('option', { name: 'TypeScript' })).toHaveFocus();
		await user.keyboard('{Home}');
		expect(screen.getByRole('option', { name: 'JavaScript' })).toHaveFocus();
		await user.keyboard('{ArrowDown}{ArrowDown}');
		expect(screen.getByRole('option', { name: 'JavaScript' })).toHaveFocus();
		await user.keyboard('{End}{Enter}');
		expect(languageSelect).toHaveValue('typescript');
	});

	it('검색창에서 Enter로 첫 결과를 선택한다', async () => {
		const user = userEvent.setup();
		await user.click(screen.getByRole('button', { name: '코드 언어: Plain Text' }));
		await user.type(screen.getByRole('searchbox', { name: '코드 언어 검색' }), 'python');
		await user.keyboard('{Enter}');
		expect(languageSelect).toHaveValue('python');
	});

	it('외부 클릭이나 포커스 이동으로 닫으면 검색어를 버리고 언어 선택을 유지한다', async () => {
		const user = userEvent.setup();
		const trigger = screen.getByRole('button', { name: '코드 언어: Plain Text' });
		await user.click(trigger);
		await user.type(screen.getByRole('searchbox', { name: '코드 언어 검색' }), 'python');
		await user.click(screen.getByRole('button', { name: '편집기 밖' }));
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		await user.click(trigger);
		expect(screen.getByRole('searchbox', { name: '코드 언어 검색' })).toHaveValue('');
		await user.keyboard('{Shift>}{Tab}{/Shift}');
		expect(trigger).toHaveFocus();
		await user.keyboard('{Shift>}{Tab}{/Shift}');
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(languageSelect).toHaveValue('text');
	});
});
