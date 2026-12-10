import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import ArchiveDeskView from '@/views/ArchiveDeskView.vue'
import ArchiveRecordView from '@/views/ArchiveRecordView.vue'
import ReportDeskView from '@/views/ReportDeskView.vue'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 }
  },
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/archive', name: 'archive', component: ArchiveDeskView },
    { path: '/archive/record/:key', name: 'archive-record', component: ArchiveRecordView },
    { path: '/report', name: 'report', component: ReportDeskView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
