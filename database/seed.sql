-- ============================================================
-- Edumatrix - Seed Data (20+ records per table)
--
-- DEMO LOGINS (local testing only - never load this file in production):
--   all users ........ Password@123
--   admin@edumatrix.com ... Admin@12345
-- Passwords are real bcrypt hashes (bcryptjs, cost 10), same as routes/auth.js.
-- ============================================================

USE edumatrix;

-- ============================================================
-- CATEGORIES (6 records)
-- ============================================================
INSERT INTO categories (name, description) VALUES
('Computer Science', 'Programming, algorithms, data structures, and software engineering'),
('Mathematics', 'Calculus, linear algebra, discrete mathematics, and statistics'),
('Physics', 'Classical mechanics, electromagnetism, thermodynamics, and quantum physics'),
('Engineering', 'Mechanical, electrical, civil, and electronics engineering'),
('Business', 'Economics, marketing, management, and finance'),
('Languages', 'Communication skills and foreign language learning');

-- ============================================================
-- USERS (25 records)
-- ============================================================
INSERT INTO users (name, email, password, role, phone) VALUES
('Aarav Sharma', 'aarav.sharma@email.com', '$2a$10$6f0YkI3zG9tKhU4o.CzW5O9HCSyneL1TQbyfa3rjHVt1uM35cjFlG', 'teacher', '9876543210'),
('Priya Patel', 'priya.patel@email.com', '$2a$10$KTE37p3zHJpIV9tnSYUGM.NVNdY47L8nEYLKIzfr8GS9s6CtPA00G', 'teacher', '9876543211'),
('Rahul Verma', 'rahul.verma@email.com', '$2a$10$2HDrvBXMHC4vfPIouhgTHutUxE9x43h0sQUnSNSqgYR.KzXzennqS', 'student', '9876543212'),
('Sneha Gupta', 'sneha.gupta@email.com', '$2a$10$faJhGKhxcm1VJav3UTgGDOxVRzoXDb3Z3hcQz.02un01mgwVTSDpO', 'student', '9876543213'),
('Arjun Singh', 'arjun.singh@email.com', '$2a$10$nprAX4QzIrgMf0P7VeWYRuj0Yx4pF7Pt32hCo/KYuE7tjkObEOovK', 'teacher', '9876543214'),
('Neha Kapoor', 'neha.kapoor@email.com', '$2a$10$eKPkWLTgBNj.km2mVAbdpeEzLI7tiGCrUvSElcuZBaSIxCio8dOXK', 'student', '9876543215'),
('Vikram Reddy', 'vikram.reddy@email.com', '$2a$10$08.gPuHZ7gwhwq1SI0ic7eMynTSXeKc0MOw.jRV5zX1CpAbbR3.Sa', 'student', '9876543216'),
('Ananya Iyer', 'ananya.iyer@email.com', '$2a$10$cKEECObkRGXK6pXfp8i/ueMhY3it0UkiwJ5VQP28jxoZTMHJB02wu', 'teacher', '9876543217'),
('Rohit Joshi', 'rohit.joshi@email.com', '$2a$10$g0MQQH6z9LtrcvTgWFjaMOfc3IEfIEVUoBXf5deuH3wXpj0AVd7Tm', 'student', '9876543218'),
('Kavita Nair', 'kavita.nair@email.com', '$2a$10$ayqYgC5gz1RpJmJbW7aT7.YvQn7i/7CpWmhusJT.KhZzhxhoxSFZq', 'student', '9876543219'),
('Dr. Meera Desai', 'meera.desai@email.com', '$2a$10$bjdshPhrkxflVkuy9bbhDuhHfJjTzPonmpQZPiRURlfDMxwCcyU22', 'teacher', '9876543220'),
('Prof. Suresh Kumar', 'suresh.kumar@email.com', '$2a$10$Mil3MkllMlwsiY8HCgteSeWuWPFY5F.0fgsDVh2wayyCCaywRKgfm', 'teacher', '9876543221'),
('Aditya Bose', 'aditya.bose@email.com', '$2a$10$v5VVUww2pUiguq1rw0KsX.wgDSs0RjOd2kgPMtLL1f3AeK7XhWbsi', 'student', '9876543222'),
('Ishita Das', 'ishita.das@email.com', '$2a$10$zeF9qeEUmoBdOWl6gbtKLO1UIeCCrEs8Qj/slsVV7r.4di0vL/scC', 'student', '9876543223'),
('Manish Tiwari', 'manish.tiwari@email.com', '$2a$10$jvJFzdMDT.3ik33.zVhD6eIJcXf5qf7ww3k5pQwqaTg60W3hCyUPq', 'student', '9876543224'),
('Pooja Mehta', 'pooja.mehta@email.com', '$2a$10$rBMDH9qFX9Cu8W.8YVwrle9sopuXaP0algfrzKBv1ZNQdFvPReic6', 'student', '9876543225'),
('Dr. Rajesh K', 'rajesh.k@email.com', '$2a$10$Yu9Ko3NzAQ3aq82wU6cKEO0JOeT2kh.8J50yljEDfgxyQLb9j9qt2', 'teacher', '9876543226'),
('Nandini Rao', 'nandini.rao@email.com', '$2a$10$leV0v2Pny.fmLeSdlUUBueSgX9KAKpmBrk6YAG7n5//jpkux9T5OK', 'student', '9876543227'),
('Karan Malhotra', 'karan.malhotra@email.com', '$2a$10$ZUJAXp02TRjx5XRlswR8vu.C3eoNZlwhJafcJYZxtHo8w.QxA6A9a', 'student', '9876543228'),
('Divya Agarwal', 'divya.agarwal@email.com', '$2a$10$5ATqR2PierGBZXGuPFmU5OhzNPbzS/Fe7C9zYyPvZxatvSQW/pR/S', 'student', '9876543229'),
('Prof. Amit Shah', 'amit.shah@email.com', '$2a$10$9B0sbYZ3iFkUoM.FY/M0hOcyjBGQ28dA8cD/Bp8dtPrfR7jfipCt.', 'teacher', '9876543230'),
('Riya Sen', 'riya.sen@email.com', '$2a$10$Xiuv2mC9KzSbJSudq1RTEeccOwl/IVMQicyFZp91VmB7OLHJzDk56', 'student', '9876543231'),
('Sameer Khan', 'sameer.khan@email.com', '$2a$10$9lnY73dOf8FafvHp/TVmYeRwFwIWs/2gQ6uxpVemH7kcsuH0BqwhS', 'student', '9876543232'),
('Tanya Chopra', 'tanya.chopra@email.com', '$2a$10$0Gn2toleDZEIRggJqcN1xeGpUBzecMdZE62TScN69MbmSQLBboCJa', 'student', '9876543233'),
('admin@edumatrix.com', 'admin@edumatrix.com', '$2a$10$gzODqXR7CbENhPHK8CGJHemlzLl5uocl8d3GZ4sdsC0kSvVzkaoTq', 'admin', '9876543000');

-- ============================================================
-- COURSES (22 records)
-- ============================================================
INSERT INTO courses (title, description, price, category_id, instructor_id, duration_hours, difficulty, status) VALUES
('Data Structures & Algorithms', 'Master arrays, linked lists, trees, graphs, and sorting algorithms', 0.00, 1, 1, 40, 'intermediate', 'published'),
('Machine Learning Fundamentals', 'Learn supervised and unsupervised learning with Python', 499.00, 1, 5, 45, 'advanced', 'published'),
('Web Development Bootcamp', 'Full-stack web development with HTML, CSS, JavaScript, React, and Node.js', 799.00, 1, 8, 60, 'beginner', 'published'),
('Database Management Systems', 'SQL, NoSQL, normalization, transactions, and query optimization', 0.00, 1, 1, 28, 'intermediate', 'published'),
('Calculus for Engineers', 'Limits, derivatives, integrals, and differential equations', 399.00, 2, 11, 35, 'intermediate', 'published'),
('Linear Algebra', 'Vectors, matrices, eigenvalues, and linear transformations', 349.00, 2, 11, 30, 'intermediate', 'published'),
('Probability and Statistics', 'Descriptive and inferential statistics, probability distributions', 449.00, 2, 2, 32, 'intermediate', 'published'),
('Discrete Mathematics', 'Logic, sets, relations, combinatorics, and graph theory', 299.00, 2, 5, 25, 'beginner', 'published'),
('Classical Mechanics', 'Newtonian mechanics, kinematics, dynamics, and conservation laws', 399.00, 3, 17, 38, 'intermediate', 'published'),
('Electromagnetism', 'Electric and magnetic fields, Maxwell equations, and electromagnetic waves', 499.00, 3, 17, 40, 'advanced', 'published'),
('Thermodynamics', 'Heat, work, entropy, and laws of thermodynamics', 449.00, 3, 8, 35, 'intermediate', 'published'),
('Engineering Mechanics', 'Statics, dynamics, and strength of materials', 399.00, 4, 8, 42, 'beginner', 'published'),
('Digital Logic Design', 'Logic gates, Boolean algebra, flip-flops, and counters', 349.00, 4, 5, 30, 'intermediate', 'published'),
('Circuit Analysis', 'Kirchhoff laws, network theorems, AC/DC circuit analysis', 449.00, 4, 8, 36, 'intermediate', 'published'),
('Introduction to Economics', 'Microeconomics, macroeconomics, supply and demand', 299.00, 5, 21, 28, 'beginner', 'published'),
('Marketing Management', 'Marketing strategies, consumer behavior, branding', 399.00, 5, 21, 32, 'intermediate', 'published'),
('Financial Accounting', 'Balance sheets, income statements, cash flow analysis', 449.00, 5, 2, 30, 'intermediate', 'published'),
('Python Programming', 'Learn Python from scratch with hands-on projects', 0.00, 1, 1, 35, 'beginner', 'published'),
('Advanced SQL', 'Complex queries, subqueries, CTEs, and performance tuning', 299.00, 1, 1, 20, 'advanced', 'published'),
('Quantum Mechanics', 'Wave functions, Schrodinger equation, and quantum states', 599.00, 3, 17, 45, 'advanced', 'published'),
('Business Analytics', 'Data-driven decision making, visualization, and reporting', 499.00, 5, 2, 30, 'intermediate', 'published'),
('React.js Masterclass', 'Build modern web applications with React, Redux, and Hooks', 699.00, 1, 5, 40, 'advanced', 'published');

-- ============================================================
-- ENROLLMENTS (30 records)
-- ============================================================
INSERT INTO enrollments (user_id, course_id, progress, completed) VALUES
(3, 1, 100.00, TRUE), (3, 3, 65.00, FALSE), (4, 1, 100.00, TRUE),
(4, 2, 45.00, FALSE), (6, 1, 80.00, FALSE), (6, 4, 20.00, FALSE),
(7, 1, 100.00, TRUE), (7, 5, 55.00, FALSE), (9, 2, 30.00, FALSE),
(9, 6, 100.00, TRUE), (10, 3, 75.00, FALSE), (10, 7, 10.00, FALSE),
(13, 1, 100.00, TRUE), (13, 8, 90.00, FALSE), (14, 4, 40.00, FALSE),
(14, 9, 25.00, FALSE), (15, 5, 60.00, FALSE), (15, 10, 15.00, FALSE),
(16, 6, 100.00, TRUE), (16, 11, 50.00, FALSE), (18, 7, 35.00, FALSE),
(18, 12, 100.00, TRUE), (19, 8, 70.00, FALSE), (19, 13, 20.00, FALSE),
(20, 9, 45.00, FALSE), (20, 14, 85.00, FALSE), (22, 10, 30.00, FALSE),
(22, 15, 100.00, TRUE), (23, 18, 95.00, FALSE), (24, 19, 10.00, FALSE);

-- ============================================================
-- BOOKS (25 records)
-- ============================================================
INSERT INTO books (title, author, isbn, category_id, price, stock, popularity, published_date) VALUES
('Introduction to Algorithms', 'Cormen, Leiserson, Rivest, Stein', '978-0262033848', 1, 899.00, 15, 95, '2009-07-31'),
('Calculus: Early Transcendentals', 'James Stewart', '978-1285741550', 2, 749.00, 20, 88, '2015-01-01'),
('University Physics', 'Young & Freedman', '978-0133969290', 3, 699.00, 12, 82, '2015-01-01'),
('The Art of Computer Programming', 'Donald E. Knuth', '978-0201896831', 1, 1299.00, 8, 76, '1997-02-01'),
('Linear Algebra and Its Applications', 'David C. Lay', '978-0321982384', 2, 599.00, 18, 70, '2015-01-01'),
('Introduction to Electrodynamics', 'David J. Griffiths', '978-1108420419', 3, 799.00, 14, 65, '2017-06-29'),
('Database Systems: The Complete Book', 'Garcia-Molina, Ullman, Widom', '978-0131873254', 1, 949.00, 10, 60, '2008-06-15'),
('Abstract Algebra', 'Dummit & Foote', '978-0471433347', 2, 849.00, 8, 55, '2003-07-14'),
('Engineering Mechanics: Statics', 'R.C. Hibbeler', '978-0133918922', 4, 699.00, 16, 72, '2015-01-01'),
('Thermodynamics: An Engineering Approach', 'Cengel & Boles', '978-0073398174', 4, 799.00, 12, 68, '2014-01-01'),
('Principles of Economics', 'N. Gregory Mankiw', '978-1305585126', 5, 549.00, 22, 80, '2017-01-01'),
('Discrete Mathematics', 'Kenneth H. Rosen', '978-0073383095', 2, 649.00, 14, 74, '2011-06-01'),
('Clean Code', 'Robert C. Martin', '978-0132350884', 1, 449.00, 25, 92, '2008-08-01'),
('Probability and Statistics', 'DeGroot & Schervish', '978-0321500465', 2, 599.00, 11, 66, '2011-01-01'),
('Digital Logic Design', 'M. Morris Mano', '978-0132067119', 4, 499.00, 13, 58, '2007-06-01'),
('Marketing Management', 'Philip Kotler', '978-0133856460', 5, 649.00, 9, 62, '2015-01-01'),
('Computer Networks', 'Tanenbaum & Wetherall', '978-0132126953', 1, 799.00, 10, 71, '2010-10-01'),
('Operating Systems: Three Easy Pieces', 'Remzi Arpaci-Dusseau', '978-1985086593', 1, 399.00, 20, 68, '2018-08-01'),
('Microelectronic Circuits', 'Sedra & Smith', '978-0199339136', 4, 899.00, 7, 55, '2014-11-01'),
('Principles of Corporate Finance', 'Brealey, Myers, Allen', '978-1259253331', 5, 749.00, 8, 52, '2019-01-01'),
('Design Patterns', 'Gang of Four', '978-0201633610', 1, 499.00, 18, 78, '1994-10-01'),
('Physics for Scientists and Engineers', 'Serway & Jewett', '978-1133947271', 3, 849.00, 10, 60, '2013-01-01'),
('Engineering Mathematics', 'K.A. Stroud', '978-0831134709', 4, 549.00, 15, 63, '2013-04-01'),
('JavaScript: The Good Parts', 'Douglas Crockford', '978-0596517748', 1, 299.00, 25, 85, '2008-05-01'),
('Corporate Finance: Core Principles', 'Stephen A. Ross', '978-1259289910', 5, 699.00, 10, 48, '2018-01-01');

-- ============================================================
-- PURCHASES (25 records)
-- ============================================================
INSERT INTO purchases (user_id, book_id, amount) VALUES
(3, 1, 899.00), (3, 13, 449.00), (4, 1, 899.00),
(6, 13, 449.00), (7, 1, 899.00), (7, 12, 649.00),
(9, 24, 299.00), (10, 2, 749.00), (10, 11, 549.00),
(13, 1, 899.00), (13, 21, 499.00), (14, 3, 699.00),
(15, 5, 599.00), (15, 14, 599.00), (16, 17, 799.00),
(18, 18, 399.00), (18, 8, 849.00), (19, 13, 449.00),
(19, 24, 299.00), (20, 12, 649.00), (20, 15, 499.00),
(22, 6, 799.00), (22, 21, 499.00), (23, 18, 399.00),
(24, 13, 449.00);

-- ============================================================
-- REVIEWS (22 records)
-- ============================================================
INSERT INTO reviews (user_id, course_id, rating, comment) VALUES
(3, 1, 5, 'Excellent course! The instructor explained everything clearly.'),
(4, 1, 4, 'Very good content, but could use more practice problems.'),
(6, 1, 5, 'Best DSA course I have ever taken. Highly recommended!'),
(7, 1, 4, 'Good course with practical examples.'),
(3, 3, 5, 'Complete web development package. Worth every penny!'),
(9, 2, 4, 'Great introduction to ML concepts.'),
(10, 3, 5, 'Amazing bootcamp. Built 3 projects during the course.'),
(13, 1, 5, 'Covered all important topics with great depth.'),
(13, 8, 5, 'Discrete math made easy. Fantastic teaching style.'),
(7, 5, 4, 'Calculus review was very helpful for my engineering courses.'),
(14, 4, 4, 'Comprehensive DBMS course with practical SQL exercises.'),
(15, 5, 3, 'Good content but pace was a bit fast.'),
(16, 6, 5, 'Linear algebra concepts explained intuitively.'),
(18, 12, 5, 'Engineering mechanics made simple. Great examples.'),
(19, 8, 4, 'Thorough coverage of discrete mathematics topics.'),
(20, 9, 3, 'Physics content is good, needs more visual demonstrations.'),
(22, 10, 4, 'Challenging but rewarding electromagnetism course.'),
(4, 2, 5, 'ML concepts explained from ground up. Perfect!'),
(10, 7, 4, 'Statistics course covers all key topics well.'),
(14, 9, 4, 'Good classical mechanics course for engineering students.'),
(18, 15, 5, 'Economics made interesting. Real-world examples were great.'),
(23, 18, 5, 'Python course - perfect for beginners!');

-- ============================================================
-- MESSAGES (10 records)
-- ============================================================
INSERT INTO messages (name, email, subject, message) VALUES
('Rahul Verma', 'rahul.verma@email.com', 'Course Inquiry', 'I would like to know more about the Machine Learning course prerequisites.'),
('Sneha Gupta', 'sneha.gupta@email.com', 'Library Access', 'How can I access the e-books after purchase?'),
('Arjun Singh', 'arjun.singh@email.com', 'Technical Support', 'The video lectures are not loading properly on my device.'),
('Neha Kapoor', 'neha.kapoor@email.com', 'Refund Request', 'I would like to request a refund for my recent book purchase.'),
('Vikram Reddy', 'vikram.reddy@email.com', 'Certification', 'How long does it take to receive the course certificate?'),
('Ananya Iyer', 'ananya.iyer@email.com', 'Partnership', 'I am interested in partnering with Edumatrix to offer my courses.'),
('Rohit Joshi', 'rohit.joshi@email.com', 'Account Issue', 'I am unable to reset my password. Please help.'),
('Kavita Nair', 'kavita.nair@email.com', 'Feature Request', 'Please add a discussion forum for each course.'),
('Aditya Bose', 'aditya.bose@email.com', 'Payment Issue', 'My payment was deducted but the book is not showing in my library.'),
('Ishita Das', 'ishita.das@email.com', 'General Feedback', 'Excellent platform! The AI chatbot is very helpful for math problems.');

SELECT 'Seed data inserted successfully!' AS status;
