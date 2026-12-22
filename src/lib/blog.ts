export const blogCategories = ['scales', 'chords', 'theory', 'practice'] as const;

export type BlogCategory = (typeof blogCategories)[number];

export const blogCategoryLabels: Record<BlogCategory, string> = {
	scales: '音階',
	chords: '和弦',
	theory: '樂理',
	practice: '練習',
};

export function isBlogCategory(value: string | null): value is BlogCategory {
	return blogCategories.includes(value as BlogCategory);
}

export function formatBlogDate(date: Date) {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}.${month}.${day}`;
}

export function categoryHref(category: BlogCategory | null, query = '') {
	const params = new URLSearchParams();
	if (category) params.set('category', category);
	if (query) params.set('q', query);
	const search = params.toString();
	return search ? `/?${search}` : '/';
}
