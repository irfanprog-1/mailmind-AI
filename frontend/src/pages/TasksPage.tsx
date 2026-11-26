import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { TaskItem } from '../types';

export default function TasksPage() {
  const { pushToast } = useToast();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [newPriority, setNewPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [showAdd, setShowAdd] = useState(false);

  const [editing, setEditing] = useState<TaskItem | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listTasks(statusFilter, priorityFilter);
      setTasks(data);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await api.createTask({
      title: newTitle.trim(),
      description: newDesc.trim(),
      deadline: newDeadline ? new Date(newDeadline).toISOString() : null,
      priority: newPriority,
    });
    setNewTitle('');
    setNewDesc('');
    setNewDeadline('');
    setShowAdd(false);
    pushToast('Task added.', 'success');
    await loadTasks();
  };

  const toggleStatus = async (task: TaskItem) => {
    const next = task.status === 'Completed' ? 'Pending' : 'Completed';
    await api.updateTask(task.id, { status: next });
    pushToast(next === 'Completed' ? 'Task marked complete.' : 'Task reopened.', 'success');
    await loadTasks();
  };

  const handleDelete = async (id: string) => {
    await api.deleteTask(id);
    pushToast('Task deleted.', 'info');
    await loadTasks();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await api.updateTask(editing.id, {
      title: editing.title,
      description: editing.description,
      priority: editing.priority,
      deadline: editing.deadline,
      deadline_uncertain: editing.deadline_uncertain,
    });
    setEditing(null);
    pushToast('Task updated.', 'success');
    await loadTasks();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-stone-950">
            Tasks & Deadlines
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Action items resolved against email timestamps and your timezone
          </p>
        </div>
        <button onClick={() => setShowAdd((s) => !s)} className="btn-primary self-start">
          <Plus className="w-4 h-4" />
          Add Task
        </button>
      </div>

      {showAdd && (
        <motion.form
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleCreate}
          className="studio-card p-5 space-y-4 border-stone-300"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-stone-950">New Task</h2>
            <button type="button" onClick={() => setShowAdd(false)} className="text-stone-400">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Task title"
              className="sm:col-span-2 px-3 py-2 text-sm border border-stone-200 rounded-xl bg-[#FAF9F6]"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as any)}
              className="px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
            >
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Description (optional)"
              className="sm:col-span-2 px-3 py-2 text-sm border border-stone-200 rounded-xl bg-[#FAF9F6]"
            />
            <input
              type="datetime-local"
              value={newDeadline}
              onChange={(e) => setNewDeadline(e.target.value)}
              className="px-3 py-2 text-sm border border-stone-200 rounded-xl bg-[#FAF9F6]"
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary px-5">
              Create Task
            </button>
          </div>
        </motion.form>
      )}

      {/* Filters */}
      <div className="studio-card p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          {['All', 'Pending', 'Completed'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                statusFilter === st
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200/80'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-1.5 text-xs font-medium bg-[#FAF9F6] border border-stone-200 rounded-xl"
        >
          <option value="All">All Priorities</option>
          <option value="High">High Priority</option>
          <option value="Medium">Medium Priority</option>
          <option value="Low">Low Priority</option>
        </select>
      </div>

      {/* Task List */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-20 rounded-2xl bg-stone-200/60 animate-pulse" />
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <div className="studio-card p-10 text-center text-sm text-stone-500">
            No tasks match your filters.
          </div>
        ) : (
          tasks.map((task) => {
            const done = task.status === 'Completed';
            return (
              <div
                key={task.id}
                className={`studio-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                  done ? 'opacity-65' : 'hover:border-stone-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => toggleStatus(task)}
                    className="mt-0.5 text-stone-400 hover:text-[#1E3A8A] shrink-0 transition active:scale-90"
                    title={done ? 'Mark as Pending' : 'Mark as Completed'}
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`font-semibold text-sm ${
                          done ? 'line-through text-stone-400' : 'text-stone-950'
                        }`}
                      >
                        {task.title}
                      </h3>
                      <span
                        className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full ${
                          task.priority === 'High'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : task.priority === 'Medium'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {task.priority}
                      </span>
                      {task.deadline_uncertain && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          <AlertCircle className="w-3 h-3" />
                          Uncertain Deadline — Review
                        </span>
                      )}
                    </div>
                    {task.description && (
                      <p className="text-xs text-stone-600">{task.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-stone-500 pt-1">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Calendar className="w-3.5 h-3.5 text-stone-400" />
                        {task.deadline
                          ? `Due: ${new Date(task.deadline).toLocaleString()}`
                          : 'No fixed deadline'}
                      </span>
                      {task.source_subject && (
                        <span className="truncate max-w-md">
                          From: <strong>{task.source_subject}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center">
                  <button
                    onClick={() => setEditing(task)}
                    className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition"
                    title="Edit task"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(task.id)}
                    className="p-2 rounded-lg text-stone-500 hover:bg-rose-50 hover:text-rose-700 transition"
                    title="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-elevated border border-stone-200 space-y-4"
          >
            <h3 className="font-display font-bold text-lg text-stone-950">Edit Task</h3>
            <input
              type="text"
              required
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
            />
            <textarea
              rows={3}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editing.priority}
                onChange={(e) => setEditing({ ...editing, priority: e.target.value })}
                className="px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <label className="flex items-center gap-2 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={editing.deadline_uncertain}
                  onChange={(e) =>
                    setEditing({ ...editing, deadline_uncertain: e.target.checked })
                  }
                />
                Flag uncertain deadline
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
