const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employeeController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const branchContextMiddleware = require('../middleware/branchContextMiddleware');
const {
  createEmployeeRules,
  updateEmployeeRules,
  employeeIdRules
} = require('../validations/employeeValidation');

router.use(authMiddleware, branchContextMiddleware, roleMiddleware(['admin', 'branch_manager']));

router.get('/', employeeController.getEmployees);
// Nhân viên đã nghỉ (xoá mềm) — phải đứng trước '/:id'.
router.get('/retired', employeeController.getRetiredEmployees);
router.get('/:id/activity-logs', employeeController.getActivityLogs);
router.get('/:id', employeeController.getEmployeeById);

router.post('/', createEmployeeRules, employeeController.createEmployee);
router.put('/:id', updateEmployeeRules, employeeController.updateEmployee);
router.delete('/:id', employeeController.deleteEmployee);
router.post('/:id/restore', employeeIdRules, employeeController.restoreEmployee);

module.exports = router;
