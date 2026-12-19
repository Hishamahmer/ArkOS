// Open WebUI v0.6.5, src/lib/utils/index.ts. See LICENSE.txt.
// Compare calendar days across month and daylight saving changes.
export const getTimeRange = (timestamp: number) => {
	const now = new Date();
	const date = new Date(timestamp * 1000); // Convert Unix timestamp to milliseconds

	// Calculate the difference in milliseconds
	const diffTime = Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()) - Date.UTC(date.getFullYear(),date.getMonth(),date.getDate());
	const diffDays = diffTime / (1000 * 3600 * 24);

	const nowDate = now.getDate();
	const nowMonth = now.getMonth();
	const nowYear = now.getFullYear();

	const dateDate = date.getDate();
	const dateMonth = date.getMonth();
	const dateYear = date.getFullYear();

	if (nowYear === dateYear && nowMonth === dateMonth && nowDate === dateDate) {
		return 'Today';
	} else if (diffDays === 1) {
		return 'Yesterday';
	} else if (diffDays <= 7) {
		return 'Previous 7 days';
	} else if (diffDays <= 30) {
		return 'Previous 30 days';
	} else if (nowYear === dateYear) {
		return date.toLocaleString(undefined, { month: 'long' });
	} else {
		return date.getFullYear().toString();
	}
};
