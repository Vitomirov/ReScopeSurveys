/**
 * Survey CSV export events — the baseline for "new responses since last export".
 * Recording an export resets the new-count for that survey (full reset even
 * when the CSV was filtered). Email runner freezes a window for download links.
 */
import { findAccessibleSurvey } from '../lib/auth/surveyAccess.js'
import {
  lastExportAtForSurvey,
  recordSurveyExport,
} from '../lib/notifications/responseNotifications.js'
import { runManualEmailExport } from '../lib/exports/runEmailExport.js'
import { cancelAutoExportDispatch } from '../lib/exports/autoExportDispatch.js'
import { createSurveyCsvStream } from '../lib/exports/streamSurveyCsv.js'
import { assertEmailExportAllowed } from '../lib/exports/assertEmailExport.js'
import { loadOrgEntitlementContext } from '../lib/billing/orgEntitlements.js'
import { csvFilename } from '../../../shared/csv/csvFilename.js'
import { ORG_MEMBER_LIST_SELECT } from '../lib/platform/orgMemberListSelect.js'
import { assertPanelAllowed, hasPanelGrant } from '../lib/auth/productAccess.js'
import {
  fetchPanelListForExport,
  isPanelCombinedExportConfigured,
  MAX_COMBINED_EXPORT_ROWS,
  runCombinedSurveyExport,
} from '../lib/exports/runCombinedExport.js'

async function ensurePanelCombinedExport(app, request, reply, survey) {
  if (!isPanelCombinedExportConfigured(app.config)) {
    reply.code(503).send({ error: 'Panel combined export is not configured.' })
    return null
  }
  const orgId = survey.organizationId ?? request.organizationId
  const panelGate = await assertPanelAllowed(app.prisma, orgId)
  if (!panelGate.ok || !hasPanelGrant(request.auth?.user)) {
    reply.code(403).send({ error: 'Panel combined export is not available.', code: 'PANEL_DENIED' })
    return null
  }
  return orgId
}

function serializeExport(row) {
  if (!row) return { timestamp: null }
  return {
    id: row.id,
    timestamp: row.exportedAt.toISOString(),
    rowCount: row.rowCount,
  }
}

export async function registerExportRoutes(app) {
  app.get('/api/surveys/exports/capabilities', async (request) => {
    const orgId = request.organizationId
    const [gate, ctx] = await Promise.all([
      assertEmailExportAllowed(app.prisma, orgId),
      loadOrgEntitlementContext(app.prisma, orgId, { provision: false }),
    ])
    const emailExport = gate.ok
    let members = []
    if (emailExport) {
      members = await app.prisma.user.findMany({
        where: { organizationId: orgId },
        orderBy: { name: 'asc' },
        select: ORG_MEMBER_LIST_SELECT,
      })
    }
    const panelCombinedExport = Boolean(
      isPanelCombinedExportConfigured(app.config)
      && ctx.ok
      && (await assertPanelAllowed(app.prisma, orgId)).ok
      && hasPanelGrant(request.auth?.user),
    )
    return {
      emailExport,
      customAutoExport: Boolean(emailExport && ctx.ok && ctx.customAutoExportAllowed),
      members,
      panelCombinedExport,
    }
  })

  app.get('/api/surveys/:id/exports/panel-panels', async (request, reply) => {
    const survey = await findAccessibleSurvey(
      app.prisma, request, request.params.id, reply,
      { id: true, organizationId: true },
    )
    if (!survey) return
    const orgId = await ensurePanelCombinedExport(app, request, reply, survey)
    if (!orgId) return

    try {
      const data = await fetchPanelListForExport(app.config, {
        organizationId: orgId,
        builderUserId: request.auth.userId,
      })
      return data
    } catch (err) {
      const status = err.statusCode || 502
      return reply.code(status).send({ error: err.message || 'Could not load panels' })
    }
  })

  app.post('/api/surveys/:id/exports/combined', async (request, reply) => {
    const survey = await findAccessibleSurvey(
      app.prisma, request, request.params.id, reply,
      { id: true, organizationId: true, survey: true, items: true },
    )
    if (!survey) return
    const orgId = await ensurePanelCombinedExport(app, request, reply, survey)
    if (!orgId) return

    const { panelId, responseIds, filters, includePassThrough } = request.body ?? {}
    if (!panelId || typeof panelId !== 'string') {
      return reply.code(400).send({ error: 'panelId is required' })
    }
    if (!Array.isArray(responseIds) || !responseIds.length) {
      return reply.code(400).send({ error: 'responseIds must be a non-empty array' })
    }
    if (responseIds.length > MAX_COMBINED_EXPORT_ROWS) {
      return reply.code(413).send({
        error: `Combined export is limited to ${MAX_COMBINED_EXPORT_ROWS.toLocaleString()} responses. Narrow your filters.`,
      })
    }
    if (filters != null && (typeof filters !== 'object' || Array.isArray(filters))) {
      return reply.code(400).send({ error: 'filters must be an object' })
    }

    try {
      const { csv, rowCount } = await runCombinedSurveyExport(app, {
        survey,
        organizationId: orgId,
        builderUserId: request.auth.userId,
        panelId,
        responseIds,
        filters: filters ?? null,
        includePassThrough: includePassThrough === true,
      })

      const ts = new Date()
      const filename = csvFilename(survey.survey?.title, ts).replace(/\.csv$/i, '_panel.csv')
      const row = await recordSurveyExport(app.prisma, {
        surveyId: survey.id,
        organizationId: orgId,
        exportedById: request.auth.userId,
        rowCount,
        filters: {
          ...(filters && typeof filters === 'object' ? filters : {}),
          combinedPanelId: panelId,
          combinedExport: true,
        },
      })
      await cancelAutoExportDispatch(app, survey.id)
      app.cache.invalidateSurvey(survey.id, orgId)

      reply.header('Content-Type', 'text/csv; charset=utf-8')
      reply.header('Content-Disposition', `attachment; filename="${filename}"`)
      reply.header('X-Export-Id', row.id)
      return reply.send(csv)
    } catch (err) {
      const status = err.statusCode || 500
      if (status < 500) {
        return reply.code(status).send({ error: err.message || 'Combined export failed' })
      }
      throw err
    }
  })

  app.get('/api/surveys/:id/exports/last', async (request, reply) => {
    const survey = await findAccessibleSurvey(
      app.prisma, request, request.params.id, reply, { id: true },
    )
    if (!survey) return

    const row = await lastExportAtForSurvey(app.prisma, survey.id)
    return serializeExport(row)
  })

  app.post('/api/surveys/:id/exports', async (request, reply) => {
    const survey = await findAccessibleSurvey(
      app.prisma, request, request.params.id, reply,
      { id: true, organizationId: true },
    )
    if (!survey) return

    const { rowCount, filters } = request.body ?? {}
    if (!Number.isInteger(rowCount) || rowCount < 0) {
      return reply.code(400).send({ error: 'rowCount must be a non-negative integer' })
    }
    if (filters != null && (typeof filters !== 'object' || Array.isArray(filters))) {
      return reply.code(400).send({ error: 'filters must be an object' })
    }

    const row = await recordSurveyExport(app.prisma, {
      surveyId: survey.id,
      organizationId: survey.organizationId ?? request.organizationId,
      exportedById: request.auth.userId,
      rowCount,
      filters: filters ?? null,
    })

    await cancelAutoExportDispatch(app, survey.id)
    app.cache.invalidateSurvey(survey.id, request.organizationId)
    return reply.code(201).send(serializeExport(row))
  })

  app.post('/api/surveys/:id/exports/email', async (request, reply) => {
    const survey = await findAccessibleSurvey(
      app.prisma, request, request.params.id, reply,
      { id: true, organizationId: true, createdById: true, survey: true },
    )
    if (!survey) return

    const orgId = survey.organizationId ?? request.organizationId
    const gate = await assertEmailExportAllowed(app.prisma, orgId)
    if (!gate.ok) {
      return reply.code(403).send({ error: gate.error, code: gate.code })
    }

    const {
      statuses,
      dateFrom,
      dateTo,
      sinceLastExport,
      allTime,
    } = request.body ?? {}
    try {
      const result = await runManualEmailExport(app, {
        survey,
        organizationId: survey.organizationId ?? request.organizationId,
        caller: {
          id: request.auth.userId,
          email: request.auth.user?.email,
          name: request.auth.user?.name,
        },
        statuses,
        dateFrom,
        dateTo,
        sinceLastExport,
        allTime,
      })
      return reply.code(200).send(result)
    } catch (err) {
      const status = err.statusCode || 500
      if (status < 500) {
        return reply.code(status).send({ error: err.message || 'Export email failed' })
      }
      throw err
    }
  })

  app.get('/api/surveys/:id/exports/:exportId/download', async (request, reply) => {
    const survey = await findAccessibleSurvey(
      app.prisma, request, request.params.id, reply,
      { id: true, organizationId: true, survey: true, items: true },
    )
    if (!survey) return

    // Any staff who can access the survey may download the frozen CSV.
    const exportRow = await app.prisma.surveyExport.findFirst({
      where: {
        id: request.params.exportId,
        surveyId: survey.id,
        organizationId: request.organizationId,
      },
    })
    if (!exportRow) {
      return reply.code(404).send({ error: 'Export not found' })
    }

    const filters = exportRow.filters && typeof exportRow.filters === 'object'
      ? exportRow.filters
      : {}
    const windowFrom = filters.windowFrom || null
    const windowTo = filters.windowTo || exportRow.exportedAt.toISOString()
    const statuses = Array.isArray(filters.statuses) && filters.statuses.length
      ? filters.statuses
      : null

    const filename = csvFilename(survey.survey?.title, exportRow.exportedAt)
    const stream = createSurveyCsvStream(app.prisma, {
      organizationId: survey.organizationId ?? request.organizationId,
      surveyId: survey.id,
      surveyItems: survey.items,
      survey: survey.survey,
      windowFrom,
      windowTo,
      statuses,
    })

    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header('Content-Disposition', `attachment; filename="${filename}"`)
    return reply.send(stream)
  })
}
