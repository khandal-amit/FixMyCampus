const fs = require("fs");

const Issue = require("../models/Issue");
const User = require("../models/User");
const AuditLog = require("../models/AuditLog");

const createAuditLog = require("../services/auditService");
const createNotification = require("../services/notificationService");
const classifyIssue = require("../services/aiService");
const applySLARule = require("../services/slaService");
const getRecommendedStaff = require("../services/assignmentService");
const generateEmbedding = require("../services/embeddingService");
const findPotentialDuplicates = require("../services/duplicateDetectionService");
const calculateIssueSimilarity = require("../services/issueSimilarityService");
const uploadIssueImage = require("../services/cloudinaryUploadService");

const { cleanString, isValidObjectId } = require("../utils/validation");

const DUPLICATE_THRESHOLD = 0.70;

const ACTIVE_STATUSES = [
    "reported",
    "assigned",
    "in_progress"
];

const removeUploadedFile = (file) => {
    if (!file || !file.path) {
        return;
    }

    fs.unlink(file.path, () => {});
};

const canManageIssue = async (issue, user) => {
    if (user.role === "admin") {
        return true;
    }

    if (user.role === "reporter") {
        return issue.reportedBy.toString() === user.userId;
    }

    if (user.role === "staff") {
        return issue.assignedTo?.toString() === user.userId;
    }

    if (user.role === "supervisor") {
        if (!issue.assignedTo) {
            return false;
        }

        const staff = await User.exists({
            _id: issue.assignedTo,
            role: "staff",
            supervisorId: user.userId
        });

        return !!staff;
    }

    return false;
};

const createIssue = async (req, res) => {
    try {
        const title = cleanString(req.body.title);
        const description = cleanString(req.body.description);
        const location = cleanString(req.body.location);

        if (!title || !description || !location) {
            return res.status(400).json({
                message: "Title, description and location are required"
            });
        }

        if (title.length > 150) {
            return res.status(400).json({
                message: "Title is too long"
            });
        }

        if (description.length > 2000) {
            return res.status(400).json({
                message: "Description is too long"
            });
        }

        if (location.length > 200) {
            return res.status(400).json({
                message: "Location is too long"
            });
        }

        // First classify the issue
        const aiResult = classifyIssue(title, description);

        // Upload to Cloudinary when configured; otherwise keep local development storage.
        const imageUrl = req.file
            ? (req.file.buffer
                ? await uploadIssueImage(req.file)
                : `/uploads/${req.file.filename}`)
            : null;

        // Create embedding for duplicate checking
        const embeddingText =
            `Title: ${title}\n` +
            `Description: ${description}\n` +
            `Location: ${location}`;

        const embedding = await generateEmbedding(embeddingText);

        const issue = await Issue.create({
            title,
            description,
            location,
            category: aiResult.category,
            priority: aiResult.priority,
            aiCategory: aiResult.category,
            aiPriority: aiResult.priority,
            aiConfidence: aiResult.confidence,
            embedding,
            image: imageUrl,
            reportedBy: req.user.userId
        });

        // Find possible duplicate issues
        const candidates = await findPotentialDuplicates(issue, 5);

        let bestDuplicate = null;

        for (const candidate of candidates) {
            if (candidate.similarity >= DUPLICATE_THRESHOLD) {
                bestDuplicate = candidate;
                break;
            }
        }

        let auditMessage =
            `Issue created. Category=${aiResult.category}, ` +
            `priority=${aiResult.priority}, ` +
            `confidence=${aiResult.confidence}`;

        if (bestDuplicate) {
            auditMessage =
                `Possible duplicate found: ${bestDuplicate.issueId} ` +
                `(score ${bestDuplicate.similarity.toFixed(3)})`;
        }

        await createAuditLog({
            issueId: issue._id,
            userId: req.user.userId,
            action: "created",
            newStatus: issue.status,
            details: auditMessage
        });

        // Duplicate candidate details are intentionally kept for the
        // supervisor/admin review endpoint, not exposed to the reporter.
        return res.status(201).json({
            message: "Issue created successfully",
            issue
        });
    } catch (error) {
        removeUploadedFile(req.file);

        console.error("Create issue error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

const classifyOnly = async (req, res) => {
    const title = cleanString(req.body.title);
    const description = cleanString(req.body.description);

    if (!title || !description) {
        return res.status(400).json({
            message: "Title and description are required"
        });
    }

    const result = classifyIssue(title, description);

    return res.json({
        result
    });
};

const checkDuplicate = async (req, res) => {
    try {
        const title = cleanString(req.body.title);
        const description = cleanString(req.body.description);
        const location = cleanString(req.body.location);
        const category = cleanString(req.body.category);

        if (!title || !description || !location) {
            return res.status(400).json({
                message: "Title, description and location are required"
            });
        }

        const text =
            `Title: ${title}\n` +
            `Description: ${description}\n` +
            `Location: ${location}`;

        const embedding = await generateEmbedding(text);

        const candidates = await findPotentialDuplicates(
            {
                title,
                description,
                location,
                category,
                embedding
            },
            10
        );

        let duplicateDetected = false;

        for (const candidate of candidates) {
            if (candidate.similarity >= DUPLICATE_THRESHOLD) {
                duplicateDetected = true;
                break;
            }
        }

        return res.json({
            threshold: DUPLICATE_THRESHOLD,
            duplicateDetected,
            candidates
        });
    } catch (error) {
        console.error("Duplicate check error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

const getIssues = async (req, res) => {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(
        Math.max(Number(req.query.limit) || 20, 1),
        100
    );

    const skip = (page - 1) * limit;
    const filter = {};

    const validStatuses = [
        "reported",
        "assigned",
        "in_progress",
        "resolved",
        "closed",
        "rejected",
        "merged"
    ];

    if (req.query.status && validStatuses.includes(req.query.status)) {
        filter.status = req.query.status;
    }

    if (req.query.category) {
        filter.category = req.query.category;
    }

    if (req.user.role === "reporter") {
        filter.reportedBy = req.user.userId;
    }

    if (req.user.role === "staff") {
        filter.assignedTo = req.user.userId;
    }

    if (req.user.role === "supervisor") {
        const staffIds = await User.find({
            role: "staff",
            supervisorId: req.user.userId
        }).distinct("_id");

        // Supervisors can see new unassigned reports so they can
        // assign them to eligible staff in their own team. Once assigned,
        // each supervisor only sees issues assigned to their own staff.
        filter.$or = [
            { assignedTo: { $in: staffIds } },
            { status: "reported", assignedTo: null }
        ];
    }

    const issues = await Issue.find(filter)
        .populate("reportedBy", "name email role")
        .populate("assignedTo", "name email role staffCategory")
        .populate("escalatedTo", "name email role")
        .populate("mergedIntoIssueId", "title status")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const total = await Issue.countDocuments(filter);

    return res.json({
        page,
        limit,
        total,
        count: issues.length,
        issues
    });
};

const getMyIssues = async (req, res) => {
    return getIssues(req, res);
};

const getQueue = async (req, res) => {
    return getIssues(req, res);
};

const confirmIssuePriority = async (req, res) => {
    try {
        const { priority } = req.body;
        const validPriorities = ["low", "medium", "high", "critical"];
        if (!validPriorities.includes(priority)) {
            return res.status(400).json({ message: "Select a valid priority" });
        }

        const issue = await Issue.findById(req.params.id);
        if (!issue) {
            return res.status(404).json({ message: "Issue not found" });
        }
        if (issue.status !== "reported" || issue.assignedTo) {
            return res.status(409).json({ message: "Priority can only be confirmed before the issue is assigned" });
        }

        const previousPriority = issue.priority;
        issue.priority = priority;
        issue.priorityConfirmed = true;
        issue.priorityConfirmedBy = req.user.userId;
        issue.priorityConfirmedAt = new Date();
        await issue.save();

        await createAuditLog({
            issueId: issue._id,
            userId: req.user.userId,
            action: "priority_confirmed",
            details: `Supervisor confirmed priority: ${previousPriority} → ${priority}`
        });

        return res.json({ message: "Issue priority confirmed successfully", issue });
    } catch (error) {
        console.error("Confirm issue priority error:", error.message);
        return res.status(500).json({ message: "Server error" });
    }
};

const assignIssue = async (req, res) => {
    try {
        const issueId = req.params.id;

        if (!isValidObjectId(issueId)) {
            return res.status(400).json({
                message: "Invalid issue ID"
            });
        }

        const issue = await Issue.findById(issueId);

        if (!issue) {
            return res.status(404).json({
                message: "Issue not found"
            });
        }

        if (!issue.priorityConfirmed) {
            return res.status(409).json({ message: "Supervisor must confirm the issue priority before assignment" });
        }

        // Assignment is a one-time operation. Only an unassigned report
        // can enter the assignment flow; use a separate future workflow
        // if a deliberate reassignment is ever required.
        if (issue.status !== "reported" || issue.assignedTo) {
            return res.status(409).json({
                message: "This issue has already been assigned or is no longer available for assignment"
            });
        }

        let staffId = req.body.staffId;

        // If no staff is selected, find the staff with the lowest workload
        if (!staffId) {
            const supervisorId =
                req.user.role === "supervisor"
                    ? req.user.userId
                    : null;

            const recommendation = await getRecommendedStaff(
                issue,
                supervisorId
            );

            if (!recommendation.recommendedStaff) {
                return res.status(404).json({
                    message: "No eligible staff available"
                });
            }

            staffId = recommendation.recommendedStaff.id;
        }

        if (!isValidObjectId(staffId)) {
            return res.status(400).json({
                message: "Invalid staff ID"
            });
        }

        const staffFilter = {
            _id: staffId,
            role: "staff",
            isActive: true
        };

        if (req.user.role === "supervisor") {
            staffFilter.supervisorId = req.user.userId;
        }

        const staff = await User.findOne(staffFilter);

        if (!staff) {
            return res.status(400).json({
                message: "Invalid staff or permission denied"
            });
        }

        if (staff.staffCategory !== issue.category) {
            return res.status(400).json({
                message: "Staff category does not match issue category"
            });
        }

        const previousStatus = issue.status;
        const wasAssigned = !!issue.assignedTo;

        issue.assignedTo = staff._id;
        issue.assignedAt = new Date();
        issue.status = "assigned";
        issue.resolvedAt = null;
        issue.closedAt = null;
        issue.resolutionNote = null;

        // Start SLA when the issue is assigned
        await applySLARule(issue);
        await issue.save();

        let details = `Issue assigned to ${staff.name}`;

        if (wasAssigned) {
            details += " (reassigned)";
        }

        await createAuditLog({
            issueId: issue._id,
            userId: req.user.userId,
            action: "assigned",
            previousStatus,
            newStatus: "assigned",
            details
        });

        await createNotification({
            recipient: staff._id,
            issue: issue._id,
            type: "issue_assigned",
            title: "New Issue Assigned",
            message: `Issue "${issue.title}" has been assigned to you.`
        });

        return res.json({
            message: "Issue assigned successfully",
            issue,
            assignedStaff: {
                id: staff._id,
                name: staff.name,
                email: staff.email,
                staffCategory: staff.staffCategory
            }
        });
    } catch (error) {
        console.error("Assign issue error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

const getAssignedIssues = async (req, res) => {
    return getIssues(req, res);
};

const updateIssueStatus = async (req, res) => {
    try {
        const issueId = req.params.id;
        const status = req.body.status;
        const resolutionNote = cleanString(req.body.resolutionNote);

        if (!isValidObjectId(issueId)) {
            return res.status(400).json({
                message: "Invalid issue ID"
            });
        }

        const issue = await Issue.findById(issueId);

        if (!issue) {
            return res.status(404).json({
                message: "Issue not found"
            });
        }

        const allowedTransitions = {
            // "assigned" is set only by the dedicated assignIssue endpoint.
            reported: ["rejected"],
            assigned: ["in_progress", "rejected"],
            in_progress: ["resolved", "rejected"],
            resolved: ["closed"],
            closed: [],
            rejected: ["reported"]
        };

        // Closing a resolved issue is reserved for supervisor/admin approval.
        if (status === "closed") {
            return res.status(403).json({ message: "Only a supervisor or admin can close a resolved issue" });
        }

        const nextStatuses = allowedTransitions[issue.status] || [];

        if (!nextStatuses.includes(status)) {
            return res.status(400).json({
                message: `Cannot change status from ${issue.status} to ${status}`
            });
        }

        if (req.user.role === "staff") {
            if (issue.assignedTo?.toString() !== req.user.userId) {
                return res.status(403).json({
                    message: "You can update only issues assigned to you"
                });
            }
        }

        if (req.user.role === "supervisor") {
            // Supervisors may reject new, unassigned reports from the review queue.
            // Other status changes remain limited to issues assigned to their own staff.
            const canRejectUnassignedReport =
                status === "rejected" &&
                issue.status === "reported" &&
                !issue.assignedTo;

            const allowed = canRejectUnassignedReport ||
                await canManageIssue(issue, req.user);

            if (!allowed) {
                return res.status(403).json({
                    message: "You can manage only unassigned reports awaiting review or issues assigned to your staff"
                });
            }
        }

        if (req.user.role === "reporter") {
            return res.status(403).json({
                message: "Reporter cannot change issue status"
            });
        }

        if (status === "resolved") {
            if (!resolutionNote) {
                return res.status(400).json({
                    message: "Resolution note is required"
                });
            }

            if (resolutionNote.length > 2000) {
                return res.status(400).json({
                    message: "Resolution note is too long"
                });
            }

            issue.resolutionNote = resolutionNote;
            issue.resolvedAt = new Date();
        }

        // If an issue is reopened, clear old assignment and SLA data
        if (status === "reported") {
            issue.assignedTo = null;
            issue.assignedAt = null;
            issue.slaDeadline = null;
            issue.escalationDeadline = null;
            issue.nextEscalationDeadline = null;
            issue.escalationLevel = 0;
            issue.isEscalated = false;
            issue.slaBreached = false;
            issue.escalatedTo = null;
            issue.resolvedAt = null;
            issue.closedAt = null;
            issue.resolutionNote = null;
        }

        const previousStatus = issue.status;
        issue.status = status;

        await issue.save();

        if (status === "resolved") {
            await createNotification({
                recipient: issue.reportedBy,
                issue: issue._id,
                type: "issue_resolved",
                title: "Issue Resolved",
                message: `Your issue "${issue.title}" has been resolved.`
            });
        }

        let action = "status_changed";

        if (status === "resolved") {
            action = "resolved";
        } else if (status === "rejected") {
            action = "rejected";
        } else if (status === "reported") {
            action = "reopened";
        }

        await createAuditLog({
            issueId: issue._id,
            userId: req.user.userId,
            action,
            previousStatus,
            newStatus: status,
            details: resolutionNote || null
        });

        return res.json({
            message: `Issue status changed to ${status}`,
            issue
        });
    } catch (error) {
        console.error("Update status error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

const closeIssue = async (req, res) => {
    try {
        const issueId = req.params.id;

        if (!isValidObjectId(issueId)) {
            return res.status(400).json({
                message: "Invalid issue ID"
            });
        }

        const issue = await Issue.findById(issueId);

        if (!issue) {
            return res.status(404).json({
                message: "Issue not found"
            });
        }

        if (issue.status !== "resolved") {
            return res.status(400).json({
                message: "Only resolved issues can be closed"
            });
        }

        if (req.user.role === "supervisor") {
            const allowed = await canManageIssue(issue, req.user);

            if (!allowed) {
                return res.status(403).json({
                    message: "You can close only your staff issues"
                });
            }
        }

        if (req.user.role !== "supervisor" && req.user.role !== "admin") {
            return res.status(403).json({
                message: "Only supervisor or admin can close issues"
            });
        }

        const previousStatus = issue.status;

        issue.status = "closed";
        issue.closedAt = new Date();

        await issue.save();

        await createNotification({
            recipient: issue.reportedBy,
            issue: issue._id,
            type: "issue_closed",
            title: "Issue Closed",
            message: `Your issue "${issue.title}" has been closed.`
        });

        await createAuditLog({
            issueId: issue._id,
            userId: req.user.userId,
            action: "closed",
            previousStatus,
            newStatus: "closed",
            details: "Issue closed after resolution"
        });

        return res.json({
            message: "Issue closed successfully",
            issue
        });
    } catch (error) {
        console.error("Close issue error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

const canSupervisorReviewIssue = async (issue, supervisorId) => {
    if (issue.status === "reported" && !issue.assignedTo) {
        return true;
    }

    if (!issue.assignedTo) {
        return false;
    }

    return !!(await User.exists({
        _id: issue.assignedTo,
        role: "staff",
        supervisorId
    }));
};

const getDuplicateCandidates = async (req, res) => {
    try {
        const issueId = req.params.id;

        if (!isValidObjectId(issueId)) {
            return res.status(400).json({ message: "Invalid issue ID" });
        }

        const issue = await Issue.findById(issueId).select("+embedding");

        if (!issue) {
            return res.status(404).json({ message: "Issue not found" });
        }

        if (!ACTIVE_STATUSES.includes(issue.status) || issue.mergedIntoIssueId) {
            return res.status(409).json({ message: "Duplicate review is available only for active, unmerged issues" });
        }

        if (req.user.role === "supervisor") {
            const allowed = await canSupervisorReviewIssue(issue, req.user.userId);
            if (!allowed) {
                return res.status(403).json({ message: "You can review duplicates only for unassigned reports or issues handled by your team" });
            }
        }

        const result = await findPotentialDuplicates(issue, 10, { includeMetadata: true });
        let candidates = result.candidates;

        if (req.user.role === "supervisor" && candidates.length) {
            const staffIds = await User.find({
                role: "staff",
                supervisorId: req.user.userId
            }).distinct("_id");

            const candidateIds = candidates.map(candidate => candidate.issueId);
            const visibleIssues = await Issue.find({
                _id: { $in: candidateIds },
                $or: [
                    { assignedTo: { $in: staffIds } },
                    { status: "reported", assignedTo: null }
                ]
            }).distinct("_id");

            const visibleIds = new Set(visibleIssues.map(id => String(id)));
            candidates = candidates.filter(candidate => visibleIds.has(String(candidate.issueId)));
        }

        return res.json({
            issueId: issue._id,
            threshold: DUPLICATE_THRESHOLD,
            searchMode: result.searchMode,
            warning: result.warning,
            candidates: candidates.map(candidate => ({
                ...candidate,
                isLikelyDuplicate: candidate.similarity >= DUPLICATE_THRESHOLD
            }))
        });
    } catch (error) {
        console.error("Duplicate candidate review error:", error.message);
        return res.status(500).json({ message: "Could not load duplicate candidates" });
    }
};

const mergeIssue = async (req, res) => {
    try {
        const sourceId = req.params.id;
        const targetId = req.body.targetIssueId;

        if (!isValidObjectId(sourceId) || !isValidObjectId(targetId)) {
            return res.status(400).json({
                message: "Valid source and target issue IDs are required"
            });
        }

        const source = await Issue.findById(sourceId).select("+embedding");
        const target = await Issue.findById(targetId).select("+embedding");

        if (!source || !target) {
            return res.status(404).json({
                message: "Source or target issue not found"
            });
        }

        if (source._id.equals(target._id)) {
            return res.status(400).json({
                message: "An issue cannot be merged into itself"
            });
        }

        if (!ACTIVE_STATUSES.includes(target.status)) {
            return res.status(400).json({
                message: "Target issue must be active"
            });
        }

        if (source.mergedIntoIssueId) {
            return res.status(400).json({
                message: "Issue is already merged"
            });
        }

        const isAdmin = req.user.role === "admin";
        const isSupervisor = req.user.role === "supervisor";

        if (!isAdmin && !isSupervisor) {
            return res.status(403).json({
                message: "Only a supervisor or admin can confirm a duplicate merge"
            });
        }

        if (isSupervisor) {
            const sourceAllowed = await canSupervisorReviewIssue(source, req.user.userId);
            const targetAllowed = await canSupervisorReviewIssue(target, req.user.userId);

            if (!sourceAllowed || !targetAllowed) {
                return res.status(403).json({
                    message: "You can merge only issues visible to your team"
                });
            }
        }

        let similarity = null;

        if (source.embedding?.length && target.embedding?.length) {
            similarity = calculateIssueSimilarity(
                source,
                target
            ).finalScore;
        }

        if (similarity !== null && similarity < 0.45) {
            return res.status(400).json({
                message: "Issues are not similar enough to merge"
            });
        }

        const previousStatus = source.status;

        source.duplicateOf = target._id;
        source.mergedIntoIssueId = target._id;
        source.status = "merged";
        source.closedAt = null;
        source.resolvedAt = null;
        source.resolutionNote = `Merged as a duplicate into issue ${target._id}`;

        await source.save();

        await createAuditLog({
            issueId: source._id,
            userId: req.user.userId,
            action: "merged",
            previousStatus,
            newStatus: "merged",
            details: `Merged as duplicate into issue ${target._id}`
        });

        await createNotification({
            recipient: source.reportedBy,
            issue: source._id,
            type: "issue_merged",
            title: "Your report was merged as a duplicate",
            message: `Your report was merged into "${target.title}" (issue #${String(target._id).slice(-6)}). You can track the original report from My Issues.`
        });

        return res.json({
            message: "Issue merged successfully",
            sourceIssueId: source._id,
            targetIssueId: target._id,
            similarity
        });

    } catch (error) {
        console.error("Merge issue error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

const getMergedOriginalIssue = async (req, res) => {
    try {
        const issueId = req.params.id;
        if (!isValidObjectId(issueId)) {
            return res.status(400).json({ message: "Invalid issue ID" });
        }

        const mergedReport = await Issue.findById(issueId)
            .select("reportedBy status mergedIntoIssueId");

        if (!mergedReport) {
            return res.status(404).json({ message: "Merged report not found" });
        }

        if (req.user.role !== "reporter" ||
            mergedReport.reportedBy.toString() !== req.user.userId ||
            mergedReport.status !== "merged" ||
            !mergedReport.mergedIntoIssueId) {
            return res.status(403).json({ message: "You cannot view the original issue for this report" });
        }

        const original = await Issue.findById(mergedReport.mergedIntoIssueId)
            .select("title category location status priority createdAt updatedAt");

        if (!original) {
            return res.status(404).json({ message: "The original issue is no longer available" });
        }

        return res.json({
            originalIssue: {
                id: original._id,
                title: original.title,
                category: original.category,
                location: original.location,
                status: original.status,
                priority: original.priority,
                createdAt: original.createdAt,
                updatedAt: original.updatedAt
            }
        });
    } catch (error) {
        console.error("Merged original issue lookup error:", error.message);
        return res.status(500).json({ message: "Could not load original issue status" });
    }
};

const getIssueAuditHistory = async (req, res) => {
    try {
        const issueId = req.params.id;

        if (!isValidObjectId(issueId)) {
            return res.status(400).json({
                message: "Invalid issue ID"
            });
        }

        const issue = await Issue.findById(issueId)
            .select("reportedBy assignedTo");

        if (!issue) {
            return res.status(404).json({
                message: "Issue not found"
            });
        }

        const allowed = await canManageIssue(issue, req.user);

        if (!allowed) {
            return res.status(403).json({
                message: "You do not have permission to view this audit history"
            });
        }

        const auditLogs = await AuditLog.find({
            issue: issue._id
        })
            .populate("performedBy", "name email role")
            .sort({ createdAt: 1 });

        return res.json({
            count: auditLogs.length,
            auditLogs
        });
    } catch (error) {
        console.error("Audit history error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

const getAssignmentRecommendation = async (req, res) => {
    try {
        const issueId = req.params.id;

        if (!isValidObjectId(issueId)) {
            return res.status(400).json({
                message: "Invalid issue ID"
            });
        }

        const issue = await Issue.findById(issueId);

        if (!issue) {
            return res.status(404).json({
                message: "Issue not found"
            });
        }

        const supervisorId =
            req.user.role === "supervisor"
                ? req.user.userId
                : null;

        const result = await getRecommendedStaff(
            issue,
            supervisorId
        );

        if (!result.recommendedStaff) {
            return res.status(404).json({
                message: "No eligible staff found for this issue category"
            });
        }

        return res.json({
            message: "Staff recommendation generated",
            recommendation: result
        });
    } catch (error) {
        console.error("Recommendation error:", error.message);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

module.exports = {
    createIssue,
    classifyOnly,
    checkDuplicate,
    getIssues,
    getMyIssues,
    getQueue,
    assignIssue,
    confirmIssuePriority,
    getAssignedIssues,
    updateIssueStatus,
    closeIssue,
    mergeIssue,
    getDuplicateCandidates,
    getMergedOriginalIssue,
    getIssueAuditHistory,
    getAssignmentRecommendation
};
