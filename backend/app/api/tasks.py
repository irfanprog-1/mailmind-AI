from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import Profile, Task
from app.models.schemas import TaskCreateRequest, TaskOut, TaskUpdateRequest

router = APIRouter(prefix="/tasks", tags=["Tasks"])


def _to_task_out(t: Task) -> TaskOut:
    return TaskOut(
        id=t.id,
        email_id=t.email_id,
        title=t.title,
        description=t.description,
        source_subject=t.source_subject,
        source_sender=t.source_sender,
        deadline=t.deadline,
        deadline_uncertain=t.deadline_uncertain,
        priority=t.priority,
        status=t.status,
        is_demo=t.is_demo,
        created_at=t.created_at,
        updated_at=t.updated_at,
    )


@router.get("", response_model=list[TaskOut])
def list_tasks(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Task).filter(Task.user_id == user.id)
    if status_filter and status_filter != "All":
        q = q.filter(Task.status == status_filter)
    if priority and priority != "All":
        q = q.filter(Task.priority == priority)
    rows = q.order_by(Task.status.asc(), Task.deadline.asc(), Task.created_at.desc()).all()
    return [_to_task_out(t) for t in rows]


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    req: TaskCreateRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    t = Task(
        user_id=user.id,
        email_id=req.email_id,
        title=req.title,
        description=req.description,
        deadline=req.deadline,
        deadline_uncertain=req.deadline_uncertain,
        priority=req.priority,
        status="Pending",
        is_demo=user.is_demo_user,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return _to_task_out(t)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: str,
    req: TaskUpdateRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    t = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    if req.title is not None:
        t.title = req.title
    if req.description is not None:
        t.description = req.description
    if req.deadline is not None:
        t.deadline = req.deadline
    if req.deadline_uncertain is not None:
        t.deadline_uncertain = req.deadline_uncertain
    if req.priority is not None:
        t.priority = req.priority
    if req.status is not None:
        t.status = req.status
    db.commit()
    db.refresh(t)
    return _to_task_out(t)


@router.delete("/{task_id}")
def delete_task(
    task_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    t = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    db.delete(t)
    db.commit()
    return {"deleted": True, "id": task_id}
