import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const data=sqliteTable('data',{id:text('id').primaryKey(),value:text('value').notNull()})
export const limits=sqliteTable('limits',{id:text('id').primaryKey(),n:integer('n').notNull(),expires:integer('expires').notNull()})
