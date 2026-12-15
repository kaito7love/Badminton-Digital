module.exports = {
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      transform: {},
      testMatch: ['<rootDir>/tests/unit/**/*.test.js']
    },
    {
      // Cần MySQL thật: TEST_DB_NAME=<db có chữ "test"> (bảng do test tự tạo bằng migration).
      displayName: 'integration',
      testEnvironment: 'node',
      transform: {},
      testMatch: ['<rootDir>/tests/integration/**/*.test.js']
    }
  ]
};
