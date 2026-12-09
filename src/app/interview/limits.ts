// Interviews run longer than the public clip page's 90 seconds. The size cap is
// still Cloudinary's free-plan limit, so a long video has to be compressed.
export const MAX_INTERVIEW_SECONDS = 180;
export const MAX_INTERVIEW_BYTES = 100 * 1024 * 1024;
// Setting (in app_settings) holding the code the correspondent types to post.
export const ACCESS_CODE_KEY = "interview_access_code";
