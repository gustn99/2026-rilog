'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import MermaidCodeBlockPreviewController from '@/shared/ui/mermaid-diagram/MermaidCodeBlockPreviewController';

import { saveRecentCodeLanguage } from '../lib/recent-code-language';

interface CodeLanguageDropdownControllerProps {
	editor: {
		domElement?: HTMLElement;
		focus: () => void;
	};
}

interface CodeLanguageDropdownProps {
	languageSelect: HTMLSelectElement;
	focusEditor: () => void;
}

interface LanguageOption {
	label: string;
	value: string;
}

const CODE_LANGUAGE_SELECT_SELECTOR = '.bn-block-content[data-content-type="codeBlock"] > div > select';

const getLanguageOptions = (languageSelect: HTMLSelectElement): LanguageOption[] =>
	Array.from(languageSelect.options, ({ text, value }) => ({ label: text, value }));

function CodeLanguageDropdown({ languageSelect, focusEditor }: CodeLanguageDropdownProps) {
	const listboxId = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const searchRef = useRef<HTMLInputElement>(null);
	const nativeSelectRef = useRef(languageSelect);
	const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
	const [isOpen, setIsOpen] = useState(false);
	const [query, setQuery] = useState('');
	const [selectedValue, setSelectedValue] = useState(languageSelect.value);
	const languageOptions = getLanguageOptions(languageSelect);
	const selectedLabel = languageOptions.find(({ value }) => value === selectedValue)?.label ?? selectedValue;
	const searchTerm = query.trim().toLowerCase();
	const filteredOptions = languageOptions.filter(
		({ label, value }) => label.toLowerCase().includes(searchTerm) || value.toLowerCase().includes(searchTerm),
	);

	useEffect(() => {
		nativeSelectRef.current = languageSelect;
		const handleNativeChange = () => {
			setSelectedValue(languageSelect.value);
			saveRecentCodeLanguage(languageSelect.value);
		};
		languageSelect.addEventListener('change', handleNativeChange);

		return () => languageSelect.removeEventListener('change', handleNativeChange);
	}, [languageSelect]);

	useEffect(() => {
		if (!isOpen) return;
		searchRef.current?.focus();

		const handleOutsidePointerDown = (event: PointerEvent) => {
			if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
				setIsOpen(false);
				setQuery('');
			}
		};

		document.addEventListener('pointerdown', handleOutsidePointerDown);
		return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
	}, [isOpen]);

	const closeDropdown = () => {
		setIsOpen(false);
		setQuery('');
	};

	const selectLanguage = (value: string) => {
		const nativeSelect = nativeSelectRef.current;
		nativeSelect.value = value;
		nativeSelect.dispatchEvent(new Event('change', { bubbles: true }));
		setSelectedValue(value);
		closeDropdown();
		requestAnimationFrame(focusEditor);
	};

	const moveOptionFocus = (currentIndex: number, direction: -1 | 1) => {
		const nextIndex = (currentIndex + direction + filteredOptions.length) % filteredOptions.length;
		optionRefs.current[nextIndex]?.focus();
	};

	return (
		<div
			className="post-write-code-language"
			ref={rootRef}
			onBlur={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget)) closeDropdown();
			}}
			onKeyDown={(event) => {
				if (!isOpen) return;
				// 검색 입력과 목록 탐색이 부모 편집기의 단축키로 전달되지 않도록 한다.
				event.stopPropagation();
				if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
					event.preventDefault();
					closeDropdown();
					triggerRef.current?.focus();
				}
			}}
		>
			<button
				ref={triggerRef}
				type="button"
				className="post-write-code-language-trigger"
				aria-controls={listboxId}
				aria-expanded={isOpen}
				aria-haspopup="listbox"
				aria-label={`코드 언어: ${selectedLabel}`}
				onClick={() => {
					if (isOpen) closeDropdown();
					else setIsOpen(true);
				}}
				onKeyDown={(event) => {
					if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
						event.preventDefault();
						event.stopPropagation();
						setIsOpen(true);
					}
				}}
			>
				{selectedLabel}
			</button>
			{isOpen && (
				<div className="post-write-code-language-popup">
					<input
						ref={searchRef}
						type="search"
						aria-label="코드 언어 검색"
						aria-controls={listboxId}
						className="post-write-code-language-search"
						placeholder="언어 검색"
						autoComplete="off"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						onKeyDown={(event) => {
							if (event.nativeEvent.isComposing) return;
							if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
								event.preventDefault();
								optionRefs.current[event.key === 'ArrowDown' ? 0 : filteredOptions.length - 1]?.focus();
							} else if (event.key === 'Enter') {
								event.preventDefault();
								const firstResult = filteredOptions[0];
								if (firstResult) selectLanguage(firstResult.value);
							}
						}}
					/>
					<div id={listboxId} className="post-write-code-language-listbox" role="listbox" aria-label="코드 언어">
						{filteredOptions.map(({ label, value }, index) => (
							<button
								type="button"
								key={value}
								ref={(element) => {
									optionRefs.current[index] = element;
								}}
								className="post-write-code-language-option"
								role="option"
								aria-selected={value === selectedValue}
								onClick={() => selectLanguage(value)}
								onKeyDown={(event) => {
									if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
										event.preventDefault();
										moveOptionFocus(index, event.key === 'ArrowDown' ? 1 : -1);
									} else if (event.key === 'Home' || event.key === 'End') {
										event.preventDefault();
										optionRefs.current[event.key === 'Home' ? 0 : filteredOptions.length - 1]?.focus();
									}
								}}
							>
								{label}
							</button>
						))}
					</div>
					{filteredOptions.length === 0 && (
						<p className="post-write-code-language-empty" role="status">
							검색 결과가 없어요.
						</p>
					)}
				</div>
			)}
		</div>
	);
}

export default function CodeLanguageDropdownController({ editor }: CodeLanguageDropdownControllerProps) {
	const [languageSelects, setLanguageSelects] = useState<HTMLSelectElement[]>([]);

	useEffect(() => {
		const editorElement = editor.domElement;
		if (editorElement === undefined) {
			return;
		}
		let managedLanguageSelects: HTMLSelectElement[] = [];

		const updateLanguageSelects = () => {
			const nextLanguageSelects = Array.from(
				editorElement.querySelectorAll<HTMLSelectElement>(CODE_LANGUAGE_SELECT_SELECTOR),
			);
			managedLanguageSelects = nextLanguageSelects;
			nextLanguageSelects.forEach((languageSelect) => {
				languageSelect.dataset.codeLanguageNative = '';
				languageSelect.setAttribute('aria-hidden', 'true');
				languageSelect.tabIndex = -1;
			});
			setLanguageSelects((currentLanguageSelects) => {
				const hasSameSelects =
					currentLanguageSelects.length === nextLanguageSelects.length &&
					currentLanguageSelects.every((languageSelect, index) => languageSelect === nextLanguageSelects[index]);

				return hasSameSelects ? currentLanguageSelects : nextLanguageSelects;
			});
		};

		updateLanguageSelects();
		const observer = new MutationObserver(updateLanguageSelects);
		observer.observe(editorElement, { childList: true, subtree: true });

		return () => {
			observer.disconnect();
			managedLanguageSelects.forEach((languageSelect) => {
				delete languageSelect.dataset.codeLanguageNative;
				languageSelect.removeAttribute('aria-hidden');
				languageSelect.removeAttribute('tabindex');
			});
		};
	}, [editor]);

	return (
		<>
			<MermaidCodeBlockPreviewController
				container={editor.domElement}
				debounceMs={300}
				label="Mermaid 다이어그램 미리보기"
			/>
			{languageSelects.map((languageSelect, index) => {
				const portalTarget = languageSelect.parentElement;
				if (portalTarget === null) {
					return null;
				}

				const blockId = languageSelect.closest<HTMLElement>('.bn-block-outer[data-id]')?.dataset.id;
				return createPortal(
					<CodeLanguageDropdown languageSelect={languageSelect} focusEditor={() => editor.focus()} />,
					portalTarget,
					blockId ?? `code-language-${index}`,
				);
			})}
		</>
	);
}
