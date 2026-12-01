# Screens to endpoints

All paths below are relative to the configured API base URL, which must end in `/api`. The frontend wrappers and their request/response types live in `src/api/endpoints.ts` and `src/api/types.ts`.

| Screen or flow | Endpoint | Method | Purpose |
| --- | --- | --- | --- |
| Login and session bootstrap | `/auth/login` | POST | Sign in with email and password |
| Registration | `/auth/register` | POST | Create an account |
| Session refresh | `/auth/refresh` | POST | Exchange the persisted refresh token for a fresh access session |
| Public course catalog and student home | `/courses` | GET | List/search courses; supports `search`, `category_id`, and `mine` |
| Public catalog, home filters, course creation | `/courses/categories` | GET | Load category filters and course form options |
| Course detail and lesson player | `/courses/{id}` | GET | Load course data, lessons, access flags, and progress |
| Course detail | `/enrollments` | POST | Enroll the current user in a course using `course_id` |
| Lesson player | `/watch-history` | POST | Record `video_id` and watch `progress` |
| Public catalog and guest library | `/books` | GET | List/search books; supports `search`, `category_id`, and `sort` |
| Book purchase | `/books/purchase` | POST | Purchase a book using `book_id` |
| Public certificate verification | `/verify/{code}` | GET | Check a certificate code |
| Student dashboard and profile | `/users/me/analytics` | GET | Load learning analytics and progress totals |
| Student profile | `/users/me` | GET | Load the current user's profile |
| Student profile | `/reports/user/me` | GET | List the current user's submitted reports |
| Student profile | `/reports` | POST | Submit a report with `subject`, `description`, and optional `category` |
| App shell and notifications | `/notifications` | GET | Load notifications and unread count |
| App shell and notifications | `/notifications/read` | PUT | Mark one notification (`id`) or all notifications as read |
| Student certificate | `/certificates/{courseId}` | GET | Load certificate and verification details |
| Student certificate download | `/certificates/{courseId}/pdf` | GET | Download the certificate PDF |
| Teacher profile | `/teacher-applications` | GET | Load the current user's teacher applications |
| Teacher profile | `/teacher-applications` | POST | Apply with `qualification` and `expertise_area` |
| Teacher dashboard and course list | `/courses?mine=true` | GET | List courses owned by the signed-in teacher |
| Teacher course creation | `/courses` | POST | Create a course with title, description, price, category, and difficulty |
| Teacher course publishing | `/courses/{id}` | PUT | Update course fields, including publication status |
| Teacher course deletion | `/courses/{id}` | DELETE | Delete a teacher-owned course |
| Teacher lesson upload | `/videos` | POST | Add a lesson; the response includes server-assigned `lesson_order` |
| Teacher lesson deletion | `/videos/{id}` | DELETE | Delete a lesson |
| Teacher wallet | `/wallet` | GET | Load balance, earnings, withdrawals, and transactions |
| Admin dashboard | `/admin/dashboard` | GET | Load platform totals and daily activity |
| Admin user management | `/admin/users` | GET | List users; supports `role` and `status` filters |
| Admin user management | `/admin/users/{id}/status` | PUT | Set a user's status to `active` or `blocked` |
| Admin reports | `/admin/reports` | GET | List reports; supports a `status` filter |
| Admin reports | `/admin/reports/{id}` | PUT | Update report status and optional admin notes |
| Admin teacher applications | `/teacher-applications` | GET | List applications; supports a `status` filter |
| Admin teacher applications | `/teacher-applications/{id}` | PUT | Approve or reject an application with `decision` |

The API map describes the frontend's current contract; the shared API-server artifact in this workspace does not yet implement these learning-platform routes.